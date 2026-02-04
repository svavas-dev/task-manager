const { Task } = require("../models");
const { saveTaskVersion } = require("../utils/taskversion.utils");
const { getNextStatus } = require("../engine/workflow.engine");
const { applyActionEffects } = require("../engine/actionEffects.engine");
const pisService = require("./external/pis.service");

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
  console.log("➡️ token exists:", !!token);
  console.log("➡️ payload:", payload);

  const task = await Task.findByPk(taskId);

  if (!task) {
    console.log("❌ Task not found in DB");
    throw new Error("Task not found");
  }

  console.log("📦 Task loaded:");
  console.log("   id:", task.id);
  console.log("   projectId:", task.projectId);
  console.log("   status:", task.status);
  console.log("   assigneeIds:", task.assigneeIds);

  // 🔐 ROLE FETCH
  let role;
  try {
    role = await getRoleSafe(task.projectId, user.id, token);
    console.log("🎭 Role from PIS:", role);
  } catch (err) {
    console.log("❌ Role fetch failed:", err.message);
    throw err;
  }

  if (!role) {
    console.log("❌ User not part of project");
    throw new Error("User not part of project");
  }

  const currentStatus = task.status;
  const isAssignee = task.assigneeIds?.includes(user.id);

  console.log("👤 Is Assignee?:", isAssignee);

  // 🔒 MEMBER ASSIGNEE CHECK
  if (role === "TEAM_MEMBER" && !isAssignee) {
    console.log("❌ BLOCKED: Member is not assigned to this task");
    throw new Error("You are not assigned to this task");
  }

  // 🔄 WORKFLOW ENGINE
  let nextStatus;
  try {
    console.log("⚙️ Checking workflow transition...");
    nextStatus = getNextStatus(currentStatus, action, role);
    console.log("✅ Transition allowed →", nextStatus);
  } catch (err) {
    console.log("❌ WORKFLOW ENGINE REJECTED ACTION");
    console.log("   Current Status:", currentStatus);
    console.log("   Action:", action);
    console.log("   Role:", role);
    console.log("   Reason:", err.message);
    throw err;
  }

  // 📝 VERSION SAVE
  try {
    console.log("📝 Saving version log...");
    await saveTaskVersion(task, user.id, `${action}: ${currentStatus} → ${nextStatus}`);
    console.log("✅ Version saved");
  } catch (err) {
    console.log("❌ Version save failed:", err.message);
    throw err;
  }

  // ⚙️ SIDE EFFECTS
  try {
    console.log("⚙️ Applying action effects...");
    await applyActionEffects(task, action, payload, user);
    console.log("✅ Effects applied");
  } catch (err) {
    console.log("❌ Action effects failed:", err.message);
    throw err;
  }

  // 🔁 UPDATE TASK
  task.status = nextStatus;
  task.lastUpdatedBy = user.id;
  task.lastAction = action;

  await task.save();
  console.log("💾 Task saved with new status:", nextStatus);

  console.log("================ TASK ACTION END ================\n");
  return task;
};
