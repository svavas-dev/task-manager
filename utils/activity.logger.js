const { TaskActivity } = require("../models");

// 🔥 Import the generator from the other file
const { generateActivityMessage } = require("./activityMessage.helper");

const logTaskActivity = async ({
  entity,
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

  /* ===============================
     Detect meaningful changed fields
  =============================== */
  let changedFields = [];

  if (previousState) {
    changedFields = Object.keys(newState).filter((key) => {
      if (["updatedAt", "createdAt"].includes(key)) return false;

      return (
        JSON.stringify(previousState[key]) !==
        JSON.stringify(newState[key])
      );
    });
  }

  /* ===============================
     Generate clean message
  =============================== */
  const entityType =
    metadata.entityType ||
    (entity.level === 0 ? "task" : "subtask");

  const entityTitle =
    metadata.entityTitle || entity.title;

  const message =
    metadata.message ||
    generateActivityMessage(actionType, entity);

  await TaskActivity.create(
    {
      taskId: entity.taskId || entity.id,
      projectId: entity.projectId || entity.teamId || (metadata && metadata.projectId) || null,
      actionType,
      performedBy: user.id,
      previousState: previousState || null,
      newState,
      metadata: {
        entityType,
        entityTitle,
        message,
        changedFields,
      },
      stateChanged: true,
    },
    { transaction }
  );
};

module.exports = {
  logTaskActivity,
};