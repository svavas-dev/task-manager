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

      await logTaskActivity({
        entity: task,
        actionType: "NEGOTIATION_REQUESTED",
        user,
        previousState,
        metadata: {
          message: `requested negotiation on ${task.level === 0 ? "task" : "subtask"} "${task.title}"`,
          reason: payload.reason.trim(),
          proposedDeadline: payload.proposedDeadline,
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

      if (!payload?.reason?.trim())
        throw new Error("Blocker reason required");

      task.isAtRisk = true;

      await logTaskActivity({
        entity: task,
        actionType: "BLOCKER_RAISED",
        user,
        previousState,
        metadata: {
          message: `raised blocker on ${task.level === 0 ? "task" : "subtask"} "${task.title}"`,
          reason: payload.reason.trim(),
          details: payload.details || null,
        },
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