const { TaskActivity } = require("../models");

exports.logTaskActivity = async ({
  task,
  actionType,
  user,
  previousState = null,
  metadata = {},
  transaction,
}) => {

  if (!task?.id) {
    throw new Error("logTaskActivity: task is required");
  }

  if (!actionType) {
    throw new Error("logTaskActivity: actionType is required");
  }

  if (!user?.id) {
    throw new Error("logTaskActivity: user is required");
  }

  const newState = task.toJSON();

  // Optional: avoid noisy logs where nothing changed
  const stateChanged =
    previousState &&
    JSON.stringify(previousState) !== JSON.stringify(newState);

  await TaskActivity.create(
    {
      taskId: task.id,
      projectId: task.projectId,
      actionType,
      performedBy: user.id,
      previousState: previousState || null,
      newState,
      metadata: metadata || {},
      stateChanged: stateChanged ?? true, // future filtering support
    },
    { transaction }
  );
};
