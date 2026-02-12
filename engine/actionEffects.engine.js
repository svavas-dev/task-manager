const { Task, TaskComment, TaskAttachment } = require("../models");

exports.applyActionEffects = async (task, action, payload, user) => {
  switch (action) {

    // ==========================
    // 🟢 SUBTASK: SUBMIT WORK
    // ==========================
    case "SUBMIT_WORK": {
      if (!payload?.workDescription)
        throw new Error("Work description required");

      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `📝 SUBTASK SUBMITTED:\n${payload.workDescription}`,
      });

      break;
    }

    // ==========================
    // 🏁 PARENT: MARK AS DONE
    // ==========================
    case "MARK_AS_DONE": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🏁 PARENT TASK MARKED AS DONE`,
      });

      break;
    }

    // ==========================
    // 🔍 MOVE TO REVIEW
    // ==========================
    case "MOVE_TO_REVIEW": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🔍 TASK MOVED TO REVIEW`,
      });

      break;
    }

    // ==========================
    // ✅ APPROVE WORK
    // ==========================
    case "APPROVE_WORK": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `✅ TASK APPROVED`,
      });

      break;
    }

    // ==========================
    // 🔁 REJECT WORK
    // ==========================
    case "REJECT_WORK": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `❌ WORK REJECTED\nReason: ${payload?.reason || "No reason provided"}`,
      });

      break;
    }

    // ==========================
    // 🔄 REOPEN TASK
    // ==========================
    case "REOPEN_TASK": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🔄 TASK REOPENED FOR REWORK`,
      });

      break;
    }

    // ==========================
    // 🔴 BLOCKER
    // ==========================
    case "RAISE_BLOCKER": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🚫 BLOCKER RAISED\nReason: ${payload.reason}\nDetails: ${payload.details}`,
      });

      task.isAtRisk = true;
      break;
    }

    // ==========================
    // 🟠 NEGOTIATION
    // ==========================
    case "NEGOTIATE": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🤝 NEGOTIATION REQUEST\nReason: ${payload.reason}\nProposed Deadline: ${payload.suggestedDeadline}`,
      });
      break;
    }

    // ==========================
    // ❌ REJECT TASK (initial rejection)
    // ==========================
    case "REJECT_TASK": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `❌ TASK REJECTED\nReason: ${payload.reason}`,
      });
      break;
    }
  }
};
