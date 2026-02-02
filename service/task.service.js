const taskRepo = require("../repository/task.repo");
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
   CREATE TASK
===================================================== */
exports.createTask = async (data, user, token) => {
    console.log("🧠 TMS RECEIVED TASK CREATE:");
  console.log("projectId:", data.projectId, typeof data.projectId);
  console.log("csfId:", data.csfId, typeof data.csfId);
  console.log("creator:", user?.id)
  try {
    if (!user?.id) throw new Error("User info missing");
    if (!data.projectId || !data.csfId) throw new Error("ProjectId/CSF required");

    await pisService.validateProjectCsf(data.projectId, data.csfId, token);

    const role = await getRoleSafe(data.projectId, user.id, token);

    if (!role) throw new Error("User not part of project");
    if (role !== "TEAM_LEAD") throw new Error("Only team leaders can create tasks");

    const payload = {
      ...data,
      creatorId: user.id,
      status: "ASSIGNED",
      level: data.parentTaskId ? 1 : 0,
    };

    return await taskRepo.create(payload);

  } catch (err) {
    console.error("CREATE TASK SERVICE ERROR:", err.message);
    throw err;
  }
};

/* =====================================================
   GET ALL PROJECT TASKS
===================================================== */
// services/task.service.js

exports.getAllProjectTasks = async (projectId, user, token) => {
  console.log("\n================ SERVICE: getAllProjectTasks ================");
  console.log("📌 Project ID:", projectId);
  console.log("👤 User:", user);
  console.log("🔑 Token present:", !!token);

  try {
    if (!user?.id) {
      console.log("❌ User missing in service");
      throw new Error("User missing");
    }

    const role = await getRoleSafe(projectId, user.id, token);
    console.log("🎭 Role fetched:", role);

    if (role !== "TEAM_LEAD") {
      console.log("⛔ Access denied — not TEAM_LEAD");
      throw new Error("Only leaders can view all tasks");
    }

    console.log("📡 Fetching tasks from repository...");
    const tasks = await taskRepo.findByProject(projectId);

    console.log("📦 Tasks fetched from DB:", tasks?.length || 0);
    console.log("🧾 Sample task:", tasks?.[0] || "No tasks found");

    console.log("================ END SERVICE =================\n");
    return tasks;

  } catch (err) {
    console.error("💥 GET ALL TASKS SERVICE ERROR:", err.message);
    throw err;
  }
};

/* =====================================================
   GET MY ASSIGNED TASKS
===================================================== */
exports.getMyAssignedTasks = async (projectId, user, token) => {
  try {
    const role = await getRoleSafe(projectId, user.id, token);
    if (!role) throw new Error("User not part of project");

    return await taskRepo.findAssignedTasks(projectId, user.id);

  } catch (err) {
    console.error("GET MY TASKS SERVICE ERROR:", err.message);
    throw err;
  }
};

/* =====================================================
   GET TASKS BY STATUS
===================================================== */
exports.getTasksByStatus = async (projectId, status, user, token) => {
  try {
    const role = await getRoleSafe(projectId, user.id, token);
    if (!role) throw new Error("User not part of project");

    if (role === "TEAM_LEAD") {
      return await taskRepo.findByStatus(projectId, status);
    }

    return await taskRepo.findAssignedTasksByStatus(projectId, user.id, status);

  } catch (err) {
    console.error("GET TASKS BY STATUS ERROR:", err.message);
    throw err;
  }
};

/* =====================================================
   GET TASK DETAIL
===================================================== */
exports.getTaskDetail = async (taskId, user, token) => {
  try {
    const task = await taskRepo.findById(taskId);
    if (!task) throw new Error("Task not found");

    const role = await getRoleSafe(task.projectId, user.id, token);

    if (role === "TEAM_LEAD") return task;
    if (task.assigneeIds?.includes(user.id)) return task;

    throw new Error("Access denied");

  } catch (err) {
    console.error("GET TASK DETAIL ERROR:", err.message);
    throw err;
  }
};
