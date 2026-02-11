const { TaskComment, TaskAttachment } = require("../models");

exports.applyActionEffects = async (task, action, payload, user) => {
  switch (action) {

    // ==========================
    // 🟢 SUBMIT WORK
    // ==========================


    case "SUBMIT_WORK": {

  // 🔒 PARENT VALIDATION
  if (task.level === 0) {  // Parent task

    const subtasks = await Task.findAll({
      where: { parentTaskId: task.id }
    });

    if (subtasks.length) {
      const notReady = subtasks.filter(t =>
        !["UNDER_REVIEW", "COMPLETED"].includes(t.status)
      );

      if (notReady.length) {
        throw new Error(
          "All subtasks must be submitted before parent task submission"
        );
      }
    }
  }

  // Existing submission logic
  if (!payload?.workDescription)
    throw new Error("Work description required");

  await TaskComment.create({
    taskId: task.id,
    userId: user.id,
    message: `📝 WORK SUBMITTED:\n${payload.workDescription}`
  });

  break;
}

  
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
