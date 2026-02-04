const { TaskComment, TaskAttachment } = require("../models");

exports.applyActionEffects = async (task, action, payload, user) => {
  switch (action) {

    // ==========================
    // 🟢 SUBMIT WORK
    // ==========================
    case "SUBMIT_WORK":
      if (!payload?.workDescription)
        throw new Error("Work description required");

      // Save submission as comment (your system uses history log pattern)
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `📝 WORK SUBMITTED:\n${payload.workDescription}\nNotes: ${payload.notes || "None"}`,
      });

      break;

    // ==========================
    // 🔴 BLOCKER
    // ==========================
    case "RAISE_BLOCKER":
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🚫 BLOCKER RAISED\nReason: ${payload.reason}\nDetails: ${payload.details}`,
      });
      task.isAtRisk = true;
      break;

    // ==========================
    // 🟠 NEGOTIATION
    // ==========================
    case "NEGOTIATE":
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🤝 NEGOTIATION REQUEST\nReason: ${payload.reason}\nProposed Deadline: ${payload.suggestedDeadline}`,
      });
      break;

    // ==========================
    // ❌ REJECT TASK
    // ==========================
    case "REJECT_TASK":
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `❌ TASK REJECTED\nReason: ${payload.reason}`,
      });
      break;
  }
};
