const { TaskActivity, Task } = require("../models");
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

  const enriched = await resolveUserNames(
    activities,
    ["performedBy"],
    token
  );

  return enriched.map((activity) => {
    const metadata = activity.metadata || {};

    let message = metadata.message || null;

    /* ==========================================
       AUTO FRIENDLY MESSAGES
    ========================================== */
    if (!message) {
      switch (activity.actionType) {

        case "BLOCKER_RAISED":
          message =
            `Raised blocker (${metadata.code || "GENERAL"})`;
          break;

        case "BLOCKER_RESOLVED":
          message = "Resolved blocker";
          break;

        case "NEGOTIATION_REQUESTED":
          message = "Requested negotiation";
          break;

        case "NEGOTIATION_RESOLVED":
          message = "Resolved negotiation";
          break;

        case "TASK_EDITED":
          message = "Updated task details";
          break;

        default:
          message = activity.actionType
            .replace(/_/g, " ")
            .toLowerCase();
      }
    }

    return {
      id: activity.id,
      actionType: activity.actionType,

      performedBy:
        activity.performedBy || "Unknown User",

      message,

      entityType: metadata.entityType || null,
      entityTitle: metadata.entityTitle || null,
      changedFields: metadata.changedFields || [],

      pauseReasonType:
        metadata.pauseReasonType || null,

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

  // Check if this task belongs to an EVENT context
  const task = await Task.findByPk(taskId, {
    attributes: ["id", "context"],
  });

  const isEventTask = task?.context === "EVENT";

  // 🔐 Authorization: Only call PIS for non-EVENT tasks
  if (!isEventTask) {
    const role = await pisService.getUserRoleInProject(
      sample.projectId,
      token
    );

    if (!role) throw new Error("Access denied");
  }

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
  limit = null,
  context = "PIS"
) => {
  if (!user?.id) throw new Error("User missing");

  const isEventTask = context === "EVENT";

  // 🔐 Authorization: Only call PIS for non-EVENT tasks
  if (!isEventTask) {
    const role = await pisService.getUserRoleInProject(
      projectId,
      token
    );

    if (!role) throw new Error("Access denied");
  }

  const activities = await TaskActivity.findAll({
    where: { projectId },
    order: [["createdAt", "DESC"]],
    ...(limit ? { limit } : {}),
    raw: true,
  });

  return await formatActivities(activities, token);
};