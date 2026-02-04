const { Task } = require("../models");
const { saveTaskVersion } = require("../utils/taskversion.utils");
const { getNextStatus } = require("../engine/workflow.engine");
const { applyActionEffects } = require("../engine/actionEffects.engine");
const pisService = require("./external/pis.service");

/* =====================================================
   PARENT SYNC FUNCTION (NEW)
===================================================== */
const syncParentFromSubtasks = async (parentId) => {
  const parent = await Task.findByPk(parentId);
  if (!parent) return;

  const subtasks = await Task.findAll({
    where: { parentTaskId: parentId },
  });

  if (!subtasks.length) return;

  const statuses = subtasks.map((t) => t.status);

  /* ================= PROGRESS ================= */
  const avgProgress =
    subtasks.reduce((sum, t) => sum + (t.progress || 0), 0) / subtasks.length;

  parent.progress = Math.round(avgProgress);

  /* ================= STATUS ================= */

  const allCompleted = statuses.every((s) => s === "COMPLETED");
  const anyBlocked = statuses.includes("BLOCKED");
  const anyInProgress = statuses.includes("IN_PROGRESS");
  const anyAssigned = statuses.includes("ASSIGNED");

  // 🟢 ALL DONE
  if (allCompleted) {
    parent.status = "COMPLETED";
  }

  // 🔴 BLOCKED overrides everything except completion
  else if (anyBlocked) {
    parent.status = "BLOCKED";
  }

  // 🔁 REOPEN PROPAGATION (CRITICAL)
  else if (parent.status === "COMPLETED" && !allCompleted) {
    parent.status = "IN_PROGRESS";
  }

  // 🟡 ACTIVE WORK
  else if (anyInProgress) {
    parent.status = "IN_PROGRESS";
  }

  // 🔵 NOT STARTED
  else if (anyAssigned) {
    parent.status = "ASSIGNED";
  }

  else {
    parent.status = "ACCEPTED";
  }

  /* ================= RISK ================= */
  parent.isAtRisk = subtasks.some((t) => t.isAtRisk);

  await parent.save();
};

/* =====================================================
   SAFE ROLE FETCH WRAPPER
===================================================== */
const getRoleSafe = async (projectId, userId, token) => {
  if (!projectId || !userId) {
    throw new Error("ProjectId or UserId missing");
  }

  try {
    return await pisService.getUserRoleInProject(projectId, userId, token);
  } catch (err) {
    console.error("PIS ROLE CHECK FAILED:", err.message);
    throw new Error("Authorization service unavailable");
  }
};

/* =====================================================
   PERFORM TASK ACTION
===================================================== */
exports.performTaskAction = async (taskId, action, user, token, payload = {}) => {
  console.log("\n================ TASK ACTION START ================");
  console.log("➡️ taskId:", taskId);
  console.log("➡️ action:", action);
  console.log("➡️ user:", user);
  console.log("➡️ payload:", payload);

  const task = await Task.findByPk(taskId);

  if (!task) throw new Error("Task not found");

  // 🚫 BLOCK DIRECT EXECUTION OF PARENT IF SUBTASKS EXIST
  if (task.level === 0) {
    const subCount = await Task.count({ where: { parentTaskId: task.id } });
    if (subCount > 0) {
      throw new Error("This task is managed through subtasks");
    }
  }

  // 🔐 ROLE FETCH
  const role = await getRoleSafe(task.projectId, user.id, token);
  if (!role) throw new Error("User not part of project");

  const currentStatus = task.status;
  const isAssignee = task.assigneeIds?.includes(user.id);

  // 🔒 MEMBER ASSIGNEE CHECK
  if (role === "TEAM_MEMBER" && !isAssignee) {
    throw new Error("You are not assigned to this task");
  }

  // 🔄 WORKFLOW ENGINE
  const nextStatus = getNextStatus(currentStatus, action, role);

  // 📝 VERSION SAVE
  await saveTaskVersion(task, user.id, `${action}: ${currentStatus} → ${nextStatus}`);

  // ⚙️ SIDE EFFECTS
  await applyActionEffects(task, action, payload, user);

  // 🔁 UPDATE TASK
  task.status = nextStatus;
  task.lastUpdatedBy = user.id;
  task.lastAction = action;

  await task.save();

  // 🌳 IF SUBTASK → SYNC PARENT
  if (task.parentTaskId) {
    await syncParentFromSubtasks(task.parentTaskId);
  }

  console.log("================ TASK ACTION END ================\n");
  return task;
};
