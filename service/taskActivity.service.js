const { TaskActivity } = require("../models");
const pisService = require("./external/pis.service");

exports.getTaskActivity = async (taskId, user, token) => {

  if (!user?.id) throw new Error("User missing");

  // Fetch one activity to get projectId
  const sample = await TaskActivity.findOne({
    where: { taskId },
  });

  if (!sample) return [];

  // Authorization check
  const role = await pisService.getUserRoleInProject(
    sample.projectId,
    user.id,
    token
  );

  if (!role) throw new Error("Access denied");

  // Fetch full timeline
  const activities = await TaskActivity.findAll({
    where: { taskId },
    order: [["createdAt", "DESC"]],
    raw: true,
  });

  return activities.map(a => ({
    id: a.id,
    actionType: a.actionType,
    performedBy: a.performedBy,
    previousState: a.previousState,
    metadata: a.metadata,
    createdAt: a.createdAt,
  }));
};
