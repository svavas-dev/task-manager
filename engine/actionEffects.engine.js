const { Task, TaskAttachment, TaskSubmission } = require("../models");
const { logTaskActivity } = require("../utils/activity.logger");

exports.applyActionEffects = async (
  task,
  action,
  payload,
  user,
  req,
  transaction
) => {

  const previousState = task.toJSON();

  switch (action) {

    /* =====================================================
       🟢 SUBMIT WORK
    ===================================================== */
    case "SUBMIT_WORK": {

      if (!payload?.workDescription?.trim())
        throw new Error("Work description is required");

      const lastSubmission = await TaskSubmission.findOne({
        where: { taskId: task.id },
        order: [["versionNumber", "DESC"]],
        transaction,
      });

      const nextVersion = lastSubmission
        ? lastSubmission.versionNumber + 1
        : 1;

      const submission = await TaskSubmission.create({
        taskId: task.id,
        submittedBy: user.id,
        versionNumber: nextVersion,
        description: payload.workDescription.trim(),
        status: "PENDING",
      }, { transaction });

      if (req?.files?.length) {
        for (const file of req.files) {
          await TaskAttachment.create({
            taskId: task.id,
            submissionId: submission.id,
            fileName: file.originalname,
            fileUrl: file.path,
            uploadedBy: user.id,
          }, { transaction });
        }
      }

      task.submittedAt = new Date();

      await logTaskActivity({
        entity: task,
        actionType: "WORK_SUBMITTED",
        user,
        previousState,
        metadata: {
          message: `submitted work for ${task.level === 0 ? "task" : "subtask"} "${task.title}"`,
          submissionId: submission.id,
          version: nextVersion,
        },
        transaction,
      });

      break;
    }

    /* =====================================================
       🔁 REJECT WORK
    ===================================================== */
    case "REJECT_WORK": {

      if (!payload?.reason?.trim())
        throw new Error("Rejection reason is mandatory");

      const latestSubmission = await TaskSubmission.findOne({
        where: { taskId: task.id, status: "PENDING" },
        order: [["versionNumber", "DESC"]],
        transaction,
      });

      if (!latestSubmission)
        throw new Error("No pending submission found");

      latestSubmission.status = "REJECTED";
      latestSubmission.reviewedBy = user.id;
      latestSubmission.reviewComment = payload.reason.trim();
      latestSubmission.reviewedAt = new Date();

      await latestSubmission.save({ transaction });

      await logTaskActivity({
        entity: task,
        actionType: "WORK_REJECTED",
        user,
        previousState,
        metadata: {
          message: `rejected submission for ${task.level === 0 ? "task" : "subtask"} "${task.title}"`,
          reason: payload.reason.trim(),
        },
        transaction,
      });

      break;
    }

    /* =====================================================
       🤝 NEGOTIATE
    ===================================================== */
  case "NEGOTIATE": {

  if (!payload?.reason?.trim())
    throw new Error("Negotiation reason is required");

  if (!payload?.proposedDeadline)
    throw new Error("Proposed deadline is required");

  task.previousStatus = previousState.status;
  task.pauseReasonType = "NEGOTIATION";
  task.pauseReasonCode = "DEADLINE_CHANGE";
  task.pausedAt = new Date();
  task.negotiationRequested = true;
  task.proposedDeadline = payload.proposedDeadline;

  await logTaskActivity({
    entity: task,
    actionType: "NEGOTIATION_REQUESTED",
    user,
    previousState,
    metadata: {
      reason: payload.reason.trim(),
      proposedDeadline: payload.proposedDeadline
    },
    transaction,
  });

  break;
}

    /* =====================================================
       ❌ REJECT TASK
    ===================================================== */
    case "REJECT_TASK": {

      if (!payload?.reason?.trim())
        throw new Error("Rejection reason required");

      await logTaskActivity({
        entity: task,
        actionType: "TASK_REJECTED",
        user,
        previousState,
        metadata: {
          message: `rejected ${task.level === 0 ? "task" : "subtask"} "${task.title}"`,
          reason: payload.reason.trim(),
        },
        transaction,
      });

      break;
    }

    /* =====================================================
       🚫 RAISE BLOCKER
    ===================================================== */
case "RAISE_BLOCKER": {

  const type = String(payload?.blockerType || "").trim();

  const allowed = [
    "DEPENDENCY_TASK",
    "REQUIREMENTS_MISSING",
    "EXTERNAL_DEPENDENCY",
    "OTHER"
  ];

  if (!allowed.includes(type)) {
    throw new Error("Invalid blocker type");
  }

  // prevent duplicate block request
  if (String(task.status).toUpperCase() === "BLOCKED") {
    throw new Error("Task is already blocked");
  }

  task.previousStatus = previousState.status;
  task.pauseReasonType = "BLOCKER";
  task.pauseReasonCode = type;
  task.pausedAt = new Date();
  task.resumedAt = null;
  task.isAtRisk = true;

  task.blockerType = type;

  // reset all blocker fields first
  task.blockedByTaskId = null;
  task.missingRequirements = null;
  task.externalDependencyName = null;
  task.externalDependencyEta = null;
  task.blockReason = null;

  /* =====================================================
     1. INTERNAL DEPENDENCY
  ===================================================== */
  if (type === "DEPENDENCY_TASK") {

    const dependencyId = Number(payload.blockedByTaskId);

    if (!dependencyId) {
      throw new Error("Dependent task is required");
    }

    if (dependencyId === Number(task.id)) {
      throw new Error("Task cannot depend on itself");
    }

    const dependencyTask = await Task.findByPk(
      dependencyId,
      { transaction }
    );

    if (!dependencyTask) {
      throw new Error("Dependent task not found");
    }

    if (Number(dependencyTask.projectId) !== Number(task.projectId)) {
      throw new Error("Dependency task must belong to same project");
    }

    if (
      ["COMPLETED", "FAILED", "MISSED"]
        .includes(String(dependencyTask.status).toUpperCase())
    ) {
      throw new Error("Cannot block on closed task");
    }

    task.blockedByTaskId = dependencyId;
    task.blockReason =
      payload.reason?.trim() ||
      `Blocked by task #${dependencyId}`;
  }

  /* =====================================================
     2. REQUIREMENTS MISSING
  ===================================================== */
  else if (type === "REQUIREMENTS_MISSING") {

    if (!Array.isArray(payload.missingRequirements)) {
      throw new Error("Requirements must be a list");
    }

    const cleanedRequirements =
      payload.missingRequirements
        .map(item => String(item).trim())
        .filter(Boolean);

    if (!cleanedRequirements.length) {
      throw new Error("At least one requirement is required");
    }

    task.missingRequirements = cleanedRequirements;

    task.blockReason =
      payload.reason?.trim() ||
      "Required resources/information missing";
  }

  /* =====================================================
     3. EXTERNAL DEPENDENCY
  ===================================================== */
  else if (type === "EXTERNAL_DEPENDENCY") {

    const dependencyName =
      String(payload.externalDependencyName || "").trim();

    if (!dependencyName) {
      throw new Error("External dependency name required");
    }

    task.externalDependencyName = dependencyName;

    task.externalDependencyEta =
      payload.externalDependencyEta || null;

    task.blockReason =
      payload.reason?.trim() ||
      `Waiting on ${dependencyName}`;
  }

  /* =====================================================
     4. OTHER
  ===================================================== */
  else if (type === "OTHER") {

    const reason =
      String(payload.reason || "").trim();

    if (!reason) {
      throw new Error("Reason is required");
    }

    task.blockReason = reason;
  }

  await logTaskActivity({
    entity: task,
    actionType: "BLOCKER_RAISED",
    user,
    previousState,
    metadata: {
      blockerType: type,
      blockedByTaskId: task.blockedByTaskId,
      missingRequirements: task.missingRequirements,
      externalDependencyName: task.externalDependencyName,
      externalDependencyEta: task.externalDependencyEta,
      blockReason: task.blockReason
    },
    transaction,
  });

  break;
}
case "RESOLVE_BLOCKER": {

  // must only resolve blocked tasks
  if (String(task.status).toUpperCase() !== "BLOCKED") {
    throw new Error("Only blocked tasks can be resolved");
  }

  task.resumedAt = new Date();

  // clear pause state
  task.pauseReasonType = null;
  task.pauseReasonCode = null;

  // keep previousStatus optional until status transition finishes
  // performTaskAction will move task back to previousStatus

  task.isAtRisk = false;

  // clear blocker data
  task.blockerType = null;
  task.blockedByTaskId = null;
  task.missingRequirements = null;
  task.externalDependencyName = null;
  task.externalDependencyEta = null;
  task.blockReason = null;

  await logTaskActivity({
    entity: task,
    actionType: "BLOCKER_RESOLVED",
    user,
    previousState,
    metadata: {
      resumedTo: task.previousStatus || "ASSIGNED"
    },
    transaction,
  });

  break;
}

case "RESOLVE_NEGOTIATION": {

  task.resumedAt = new Date();
  task.pauseReasonType = null;
  task.pauseReasonCode = null;
  task.negotiationRequested = false;

  await logTaskActivity({
    entity: task,
    actionType: "NEGOTIATION_RESOLVED",
    user,
    previousState,
    transaction,
  });

  break;
}
    /* =====================================================
       🔄 REOPEN TASK
    ===================================================== */
    case "REOPEN_TASK": {

      await logTaskActivity({
        entity: task,
        actionType: "TASK_REOPENED",
        user,
        previousState,
        metadata: {
          message: `reopened ${task.level === 0 ? "task" : "subtask"} "${task.title}"`,
        },
        transaction,
      });

      break;
    }

    default:
      break;
  }
};