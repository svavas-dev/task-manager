const { Task } = require("../models");
const { saveTaskVersion } = require("../utils/taskversion.utils");
const { canTransition } = require("../engine/workflow.engine");

exports.performTaskAction = async (taskId, action, user) => {
  const task = await Task.findByPk(taskId);
  if (!task) throw new Error("Task not found");

  const currentStatus = task.status;

  let nextStatus;

  switch (action) {
    case "ACCEPT":
      nextStatus = "ACCEPTED";
      break;

    case "START":
      nextStatus = "IN_PROGRESS";
      break;

    case "SUBMIT":
      nextStatus = "UNDER_REVIEW";
      break;

    case "APPROVE":
      nextStatus = "COMPLETED";
      break;

    case "REJECT":
      nextStatus = "IN_PROGRESS";
      break;

    case "BLOCK":
      nextStatus = "BLOCKED";
      break;

    default:
      throw new Error("Invalid action");
  }

  if (!canTransition(currentStatus, nextStatus)) {
    throw new Error(`Cannot move from ${currentStatus} to ${nextStatus}`);
  }

  // 🔥 SAVE VERSION BEFORE CHANGING
  await saveTaskVersion(task, user.id, `Status change: ${currentStatus} → ${nextStatus}`);

  task.status = nextStatus;
  await task.save();

  return task;
};
