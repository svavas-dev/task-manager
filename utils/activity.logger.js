const { TaskActivity } = require("../models");

exports.logTaskActivity = async ({
  entity,                // 🔥 renamed from task (more generic)
  actionType,
  user,
  previousState = null,
  metadata = {},
  transaction,
}) => {
  if (!entity?.id) {
    throw new Error("logTaskActivity: entity is required");
  }

  if (!actionType) {
    throw new Error("logTaskActivity: actionType is required");
  }

  if (!user?.id) {
    throw new Error("logTaskActivity: user is required");
  }

  const newState = entity.toJSON();

  // ✅ Detect changed fields (smart diff)
  let changedFields = [];

  if (previousState) {
    changedFields = Object.keys(newState).filter(
      (key) =>
        JSON.stringify(previousState[key]) !==
        JSON.stringify(newState[key])
    );
  }

  const stateChanged =
    previousState &&
    JSON.stringify(previousState) !== JSON.stringify(newState);

  // ✅ Smart metadata structure
  const enrichedMetadata = {
    entityType: metadata.entityType || "TASK",      // TASK / SUBTASK / etc.
    entityTitle: metadata.entityTitle || entity.title,
    changedFields,
    ...metadata,
  };

  await TaskActivity.create(
    {
      taskId: entity.taskId || entity.id, // supports subtasks
      projectId: entity.projectId,
      actionType,
      performedBy: user.id,
      previousState: previousState || null,
      newState,
      metadata: enrichedMetadata,
      stateChanged: stateChanged ?? true,
    },
    { transaction }
  );
};
