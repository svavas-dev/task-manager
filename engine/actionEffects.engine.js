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

  /* ============================================
     ONLY LEADER CAN REJECT
  ============================================ */

  if (role !== "LEADER") {
    throw new Error("Only leaders can reject work");
  }

  const {
    subtaskId,
    reason,
    description,
  } = payload || {};

  if (!subtaskId) {
    throw new Error("Subtask ID is required");
  }

  if (!reason?.trim()) {
    throw new Error("Rework reason is required");
  }

  /* ============================================
     FIND SUBTASK
  ============================================ */

  const subtask = await Task.findByPk(subtaskId);

  if (!subtask) {
    throw new Error("Subtask not found");
  }

  /* ============================================
     VERIFY SUBTASK BELONGS TO PARENT TASK
  ============================================ */

  if (subtask.parentTaskId !== task.id) {
    throw new Error(
      "Selected subtask does not belong to this task"
    );
  }

  /* ============================================
     MARK SUBTASK FOR REWORK
  ============================================ */

  subtask.needsRework = true;

  subtask.reworkReason =
    description?.trim() || reason.trim();

  subtask.reworkRequestedAt = new Date();

  await subtask.save();

  /* ============================================
     REJECT LATEST PENDING SUBMISSION
  ============================================ */

  const latestSubmission =
    await TaskSubmission.findOne({
      where: {
        taskId: subtask.id,
        status: "PENDING",
      },

      order: [["createdAt", "DESC"]],
    });

  if (latestSubmission) {

    latestSubmission.status = "REJECTED";

    latestSubmission.reviewComment =
      description?.trim() || reason.trim();

    latestSubmission.reviewedBy = user.id;

    latestSubmission.reviewedAt = new Date();

    await latestSubmission.save();
  }

  /* ============================================
     MOVE PARENT TASK BACK TO IN_PROGRESS
  ============================================ */

  task.status = "IN_PROGRESS";

  /* ============================================
     ACTIVITY LOG
  ============================================ */

  await createTaskActivity({
    taskId: task.id,

    action: "WORK_REJECTED",

    performedBy: user.id,

    details: {
      subtaskId: subtask.id,
      subtaskTitle: subtask.title,
      reason,
    },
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

  if (!payload?.reason?.trim()) {
    throw new Error("Rejection reason required");
  }

  const rejectionReason = payload.reason.trim();

  // ✅ Store previous state BEFORE change
  task.previousStatus = task.status;

  // ✅ Set correct state (CRITICAL FIX)
  task.status = "REJECTED";

  // Optional but recommended
  task.rejectionReason = rejectionReason;
  task.rejectedAt = new Date();

  // ✅ Reset execution-related fields
  task.progress = 0;
  task.isAtRisk = false;

  // ⚠️ IMPORTANT: If parent task, reset children
  if (task.level === 0) {
    await Task.update(
      {
        status: "ASSIGNED",
        progress: 0,
        isAtRisk: false,
      },
      {
        where: { parentTaskId: task.id },
        transaction,
      }
    );
  }

  // ✅ Log activity AFTER state change
  await logTaskActivity({
    entity: task,
    actionType: "TASK_REJECTED",
    user,
    previousState,
    metadata: {
      message: `rejected ${task.level === 0 ? "task" : "subtask"} "${task.title}"`,
      reason: rejectionReason,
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

  const current = String(task.status).toUpperCase();

  // prevent duplicate request / already blocked
  if (
    current === "BLOCKED" ||
    current === "BLOCKER_PENDING_APPROVAL"
  ) {
    throw new Error("Task already has an active blocker request");
  }

  /* ==========================================
     SAVE PREVIOUS WORKING STATE
  ========================================== */
  task.previousStatus = previousState.status;
  task.pauseReasonType = "BLOCKER";
  task.pauseReasonCode = type;
  task.pausedAt = new Date();
  task.resumedAt = null;
  task.isAtRisk = true;

  task.blockerType = type;

  // approval metadata
  task.blockRequestedAt = new Date();
  task.blockApprovedAt = null;
  task.blockApprovedBy = null;
  task.blockRejectedAt = null;
  task.blockRejectedBy = null;

  /* ==========================================
     RESET OLD BLOCKER DATA
  ========================================== */
  task.blockedByTaskId = null;
  task.missingRequirements = null;
  task.externalDependencyName = null;
  task.externalDependencyEta = null;
  task.blockReason = null;

  /* =====================================================
     1. INTERNAL DEPENDENCY
  ===================================================== */
  if (type === "DEPENDENCY_TASK") {

    const dependencyId =
      String(payload.blockedByTaskId || "").trim();

    if (!dependencyId) {
      throw new Error("Dependent task is required");
    }

    if (dependencyId === String(task.id)) {
      throw new Error("Task cannot depend on itself");
    }

    const dependencyTask = await Task.findByPk(
      dependencyId,
      { transaction }
    );

    if (!dependencyTask) {
      throw new Error("Dependent task not found");
    }

    if (
      String(dependencyTask.projectId) !==
      String(task.projectId)
    ) {
      throw new Error(
        "Dependency task must belong to same project"
      );
    }

    if (
      ["COMPLETED", "FAILED", "MISSED"]
        .includes(
          String(dependencyTask.status).toUpperCase()
        )
    ) {
      throw new Error("Cannot block on closed task");
    }

    task.blockedByTaskId = dependencyId;

    task.blockReason =
      payload.reason?.trim() ||
      `Waiting for dependent task completion`;
  }

  /* =====================================================
     2. REQUIREMENTS MISSING
  ===================================================== */
  else if (type === "REQUIREMENTS_MISSING") {

    if (!Array.isArray(payload.missingRequirements)) {
      throw new Error(
        "Requirements must be a list"
      );
    }

    const cleanedRequirements =
      payload.missingRequirements
        .map(item => String(item).trim())
        .filter(Boolean);

    if (!cleanedRequirements.length) {
      throw new Error(
        "At least one requirement is required"
      );
    }

    task.missingRequirements =
      cleanedRequirements;

    task.blockReason =
      payload.reason?.trim() ||
      "Missing required information/resources";
  }

  /* =====================================================
     3. EXTERNAL DEPENDENCY
  ===================================================== */
  else if (type === "EXTERNAL_DEPENDENCY") {

    const dependencyName =
      String(
        payload.externalDependencyName || ""
      ).trim();

    if (!dependencyName) {
      throw new Error(
        "External dependency name required"
      );
    }

    task.externalDependencyName =
      dependencyName;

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

  /* ==========================================
     AUDIT LOG
  ========================================== */
  await logTaskActivity({
    entity: task,
    actionType: "BLOCKER_REQUESTED",
    user,
    previousState,
    metadata: {
      blockerType: type,
      blockedByTaskId: task.blockedByTaskId,
      missingRequirements:
        task.missingRequirements,
      externalDependencyName:
        task.externalDependencyName,
      externalDependencyEta:
        task.externalDependencyEta,
      blockReason: task.blockReason,
      approvalStatus: "PENDING"
    },
    transaction,
  });

  break;
}
/* =====================================================
   APPROVE BLOCKER
===================================================== */
case "APPROVE_BLOCKER": {

  if (
    String(task.status).toUpperCase() !==
    "BLOCKER_PENDING_APPROVAL"
  ) {
    throw new Error(
      "Only pending blocker requests can be approved"
    );
  }

  task.blockApprovedAt = new Date();
  task.blockApprovedBy = user.id;
  task.blockRejectedAt = null;
  task.blockRejectedBy = null;

  task.isAtRisk = true;

  await logTaskActivity({
    entity: task,
    actionType: "BLOCKER_APPROVED",
    user,
    previousState,
    metadata: {
      blockerType: task.blockerType,
      nextState: "BLOCKED"
    },
    transaction,
  });

  break;
}


/* =====================================================
   REJECT BLOCKER
===================================================== */
case "REJECT_BLOCKER": {

  if (
    String(task.status).toUpperCase() !==
    "BLOCKER_PENDING_APPROVAL"
  ) {
    throw new Error(
      "Only pending blocker requests can be rejected"
    );
  }

  task.blockRejectedAt = new Date();
  task.blockRejectedBy = user.id;

  task.rejectionReason =
    String(payload.reason || "").trim() ||
    "Blocker request rejected";

  task.resumedAt = new Date();

  task.pauseReasonType = null;
  task.pauseReasonCode = null;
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
    actionType: "BLOCKER_REJECTED",
    user,
    previousState,
    metadata: {
      resumedTo:
        task.previousStatus || "ASSIGNED",
      reason: task.rejectionReason
    },
    transaction,
  });

  break;
}


/* =====================================================
   RESOLVE BLOCKER
   (Manual OR System Triggered)
===================================================== */
case "RESOLVE_BLOCKER": {

  if (
    String(task.status).toUpperCase() !==
    "BLOCKED"
  ) {
    throw new Error(
      "Only blocked tasks can be resolved"
    );
  }

  const type =
    String(task.blockerType || "").trim();

  /* ------------------------------------------
     RULES PER BLOCKER TYPE
  ------------------------------------------ */

  // 1️⃣ INTERNAL DEPENDENCY
  if (type === "DEPENDENCY_TASK") {

    const dependencyTask =
      await Task.findByPk(
        task.blockedByTaskId,
        { transaction }
      );

    if (!dependencyTask) {
      throw new Error(
        "Dependency task not found"
      );
    }

    if (
      String(
        dependencyTask.status
      ).toUpperCase() !== "COMPLETED"
    ) {
      throw new Error(
        "Dependency task not completed yet"
      );
    }
  }

  // 2️⃣ REQUIREMENTS MISSING
  // manual leader resolve allowed directly

  // 3️⃣ EXTERNAL DEPENDENCY
  if (type === "EXTERNAL_DEPENDENCY") {

    if (
      task.externalDependencyEta &&
      new Date() <
        new Date(
          task.externalDependencyEta
        )
    ) {
      throw new Error(
        "Expected resolution date not reached"
      );
    }
  }

  // 4️⃣ OTHER
  // manual leader resolve allowed directly

  /* ------------------------------------------
     CLEAR BLOCKER STATE
  ------------------------------------------ */

  task.resumedAt = new Date();

  task.pauseReasonType = null;
  task.pauseReasonCode = null;

  task.isAtRisk = false;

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
      resumedTo:
        task.previousStatus || "ASSIGNED",
      resolvedAt:
        new Date().toISOString()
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