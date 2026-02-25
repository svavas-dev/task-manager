const { TaskActivity } = require("../models");
const pisService = require("./external/pis.service");
const { resolveUserNames } = require("../utils/userResolver");

const dayjs = require("dayjs");
const relativeTime = require("dayjs/plugin/relativeTime");
dayjs.extend(relativeTime);

/* =========================================================
   🔹 Utility: Format Activities (Shared by both APIs)
========================================================= */
const formatActivities = async (activities, token) => {
  if (!Array.isArray(activities) || activities.length === 0) {
    return [];
  }

  // 🔹 Resolve UUID → Name using YOUR resolver
  const enriched = await resolveUserNames(
    activities,
    ["performedBy"],
    token
  );

  return enriched.map((activity) => {
    const metadata = activity.metadata || {};

    return {
      id: activity.id,
      actionType: activity.actionType,

      // Now replaced with actual name
      performedBy: activity.performedBy || "Unknown User",

      // Always prefer stored message
      message: metadata.message || null,

      entityType: metadata.entityType || null,
      entityTitle: metadata.entityTitle || null,
      changedFields: metadata.changedFields || [],

      timeAgo: dayjs(activity.createdAt).fromNow(),
      createdAt: activity.createdAt,
    };
  });
};

/* =========================================================
   1️⃣ TASK-LEVEL ACTIVITY
========================================================= */
exports.getTaskActivity = async (taskId, user, token) => {
  if (!user?.id) throw new Error("User missing");

  const sample = await TaskActivity.findOne({
    where: { taskId },
  });

  if (!sample) return [];

  // 🔐 Authorization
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

  return await formatActivities(activities, token);
};

/* =========================================================
   2️⃣ PROJECT-LEVEL ACTIVITY
========================================================= */
exports.getProjectActivity = async (
  projectId,
  user,
  token,
  limit = null
) => {
  if (!user?.id) throw new Error("User missing");

  // 🔐 Authorization
  const role = await pisService.getUserRoleInProject(
    projectId,
    user.id,
    token
  );

  if (!role) throw new Error("Access denied");

  const activities = await TaskActivity.findAll({
    where: { projectId },
    order: [["createdAt", "DESC"]],
    ...(limit ? { limit } : {}),
    raw: true,
  });

  return await formatActivities(activities, token);
};