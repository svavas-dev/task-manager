const { Task, TaskComment, TaskAttachment, TaskSubmission } = require("../models");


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
       - Create submission
       - Attach files
       - No row locking required
    ===================================================== */
    case "SUBMIT_WORK": {

      if (!payload?.workDescription?.trim())
        throw new Error("Work description is required");

      // 🔹 Read last submission (NO LOCK)
      const lastSubmission = await TaskSubmission.findOne({
        where: { taskId: task.id },
        order: [["versionNumber", "DESC"]],
        transaction,
      });

      const nextVersion = lastSubmission
        ? lastSubmission.versionNumber + 1
        : 1;

      // 🔹 Create submission
      const submission = await TaskSubmission.create({
        taskId: task.id,
        submittedBy: user.id,
        versionNumber: nextVersion,
        description: payload.workDescription.trim(),
        status: "PENDING",
      }, { transaction });

      // 🔹 Attachments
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
        task,
        actionType: "WORK_SUBMITTED",
        user,
        previousState,
        metadata: {
          submissionId: submission.id,
          version: nextVersion,
        },
        transaction,
      });

      break;
    }

    /* =====================================================
       🔁 REJECT WORK
       - Lock only the submission row being updated
    ===================================================== */
    case "REJECT_WORK": {

      if (!payload?.reason?.trim())
        throw new Error("Rejection reason is mandatory");

      // 🔹 Lock ONLY the submission row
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
        task,
        actionType: "WORK_REJECTED",
        user,
        previousState,
        metadata: {
          submissionId: latestSubmission.id,
          reason: payload.reason.trim(),
        },
        transaction,
      });

      break;
    }

    /* =====================================================
       🤝 NEGOTIATE
       - No row locking needed
    ===================================================== */
  case "NEGOTIATE": {

  if (!payload?.reason?.trim())
    throw new Error("Negotiation reason is required");

  if (!payload?.proposedDeadline)
    throw new Error("Proposed deadline is required");

  await logTaskActivity({
    task,
    actionType: "NEGOTIATION_REQUESTED",
    user,
    previousState,
    metadata: {
      reason: payload.reason.trim(),
      proposedDeadline: payload.proposedDeadline,
    },
    transaction,
  });

  break;
}


    /* =====================================================
       ❌ REJECT TASK (INITIAL ASSIGNMENT)
    ===================================================== */
    case "REJECT_TASK": {

      if (!payload?.reason?.trim())
        throw new Error("Rejection reason required");

      await logTaskActivity({
        task,
        actionType: "TASK_REJECTED",
        user,
        previousState,
        metadata: {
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
        task,
        actionType: "BLOCKER_RAISED",
        user,
        previousState,
        metadata: {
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
        task,
        actionType: "TASK_REOPENED",
        user,
        previousState,
        transaction,
      });

      break;
    }

    /* =====================================================
       DEFAULT
    ===================================================== */
    default:
      break;
  }
};

