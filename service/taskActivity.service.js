const { TaskActivity } = require("../models");
const pisService = require("./external/pis.service");


// ==========================
// 1️⃣ Task-Level Activity
// ==========================
exports.getTaskActivity = async (taskId, user, token) => {

  if (!user?.id) throw new Error("User missing");

  const sample = await TaskActivity.findOne({
    where: { taskId },
  });

  if (!sample) return [];

  const role = await pisService.getUserRoleInProject(
    sample.projectId,
    user.id,
    token
  );

  if (!role) throw new Error("Access denied");

  const activities = await TaskActivity.findAll({
    where: { taskId },
    order: [["createdAt", "DESC"]],
    raw: true,
  });

  return activities;
};


// ==========================
// 2️⃣ Project-Level Activity  ✅ ADD THIS
// ==========================
const dayjs = require("dayjs");
const relativeTime = require("dayjs/plugin/relativeTime");
dayjs.extend(relativeTime);

const { resolveUserNames } = require("../utils/userResolver");

exports.getProjectActivity = async (
  projectId,
  user,
  token,
  limit = null
) => {
  if (!user?.id) throw new Error("User missing");

  const role = await pisService.getUserRoleInProject(
    projectId,
    user.id,
    token
  );

  if (!role) throw new Error("Access denied");

  const activities = await TaskActivity.findAll({
    where: { projectId },
    order: [["createdAt", "DESC"]],
    ...(limit && { limit }),
    raw: true,
  });

  // ✅ Resolve UUID → Name
  const enriched = await resolveUserNames(
    activities,
    ["performedBy"],
    token
  );

  // ✅ Normalize response shape for frontend
return enriched.map((activity) => ({
  ...activity,
  entityType: activity.metadata?.entityType,
  entityTitle: activity.metadata?.entityTitle,
  changedFields: activity.metadata?.changedFields || [],
  timeAgo: dayjs(activity.createdAt).fromNow(),
}));

};
