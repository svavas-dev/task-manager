const { Task } = require("../models");
const { saveTaskVersion } = require("../utils/taskversion.utils");
const { canTransition } = require("../engine/workflow.engine");

exports.performTaskAction = async (taskId, action, user, payload) => {
  const task = await Task.findByPk(taskId);
  if (!task) throw new Error("Task not found");

  // 1️⃣ Permission check
  if (!canUserPerformAction(task, action, user.role)) {
    throw new Error("Not allowed");
  }

  const currentStatus = task.status;
  const nextStatus = getNextStatus(action);

  // 2️⃣ Transition validation
  if (!canTransition(currentStatus, nextStatus)) {
    throw new Error(`Cannot move from ${currentStatus} to ${nextStatus}`);
  }

  // 3️⃣ Save version
  await saveTaskVersion(task, user.id, `Status: ${currentStatus} → ${nextStatus}`);

  // 4️⃣ Action-specific side effects
  applyActionEffects(task, action, payload);

  // 5️⃣ Status update
  task.status = nextStatus;
  task.lastUpdatedBy = user.id;
  await task.save();

  return task;
};
