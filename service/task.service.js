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
    console.log("🧪 FULL REQUEST BODY:", data);

const payload = {
  title: data.title,
  description: data.description,
  expectedOutcome: data.expectedOutcome,

  projectId: data.projectId,
  csfId: data.csfId,

  // ✅ CORRECT FIELD
 assigneeIds: Array.isArray(data.assigneeIds)
  ? data.assigneeIds
  : Array.isArray(data.assigneeId)
    ? data.assigneeId
    : data.assigneeId
      ? [data.assigneeId]
      : [],


  creatorId: user.id,
  priority: data.priority,
  status: "ASSIGNED",
  level: data.parentTaskId ? 1 : 0,

  startDate: data.startDate,

  // DB column name
  deadline: data.endDate,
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

  try {
    if (!user?.id) throw new Error("User missing");

    const role = await getRoleSafe(projectId, user.id, token);
    if (role !== "TEAM_LEAD")
      throw new Error("Only leaders can view all tasks");

    // 1️⃣ Fetch raw tasks
    const tasks = await taskRepo.findByProject(projectId);

    // 2️⃣ Fetch enrichment data from PIS
    const [members, csfs] = await Promise.all([
      pisService.getProjectMembers(projectId, token),
      pisService.getProjectCSFs(projectId, token),
    ]);

    // 3️⃣ Convert DB tasks → View Model
    const enrichedTasks = tasks.map((task) => {
      const assigneeId = task.assigneeIds?.[0] || null;
      const member = members.find((m) => m.id === assigneeId);
      const csf = csfs.find((c) => c.id === task.csfId);

      return {
        id: task.id,
        title: task.title,
        description: task.description,
        expectedOutcome: task.expectedOutcome,

        status: task.status.toLowerCase().replace("_", "-"),
        priority: task.priority.toLowerCase(),

        assignee: member
          ? {
              id: member.id,
              name: member.name,
              role: member.role,
            }
          : null,

        startDate: task.startDate,
        endDate: task.deadline, // 🔥 FIXED

        csf: csf
          ? {
              id: csf.id,
              name: csf.objective || csf.name,
            }
          : null,

        createdAt: task.createdAt,
        updatedAt: task.updatedAt,
      };
    });

    return enrichedTasks;

  } catch (err) {
    console.error("💥 GET ALL TASKS SERVICE ERROR:", err.message);
    throw err;
  }
};

/* =====================================================
   GET MY ASSIGNED TASKS
===================================================== */
exports.getMyAssignedTasks = async (projectId, user, token) => {
  const role = await getRoleSafe(projectId, user.id, token);
  if (!role) throw new Error("User not part of project");

  const tasks = await taskRepo.findAssignedTasks(projectId, user.id);

  return tasks.map(t => ({
    id: t.id,
    projectId: t.projectId,
    csfId: t.csfId,
    creatorId: t.creatorId,
    assigneeIds: [], // optional — not required in My Tasks view
    title: t.title,
    description: t.description,
    expectedOutcome: t.expectedOutcome || [],
    priority: t.priority,
    status: t.status,
    progress: t.progress || 0,
    isAtRisk: t.isAtRisk,
    deadline: t.deadline,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt
  }));
};
/* =====================================================
   GET PERSONAL TASKS FOR USER DASH
===================================================== */
const { Op, Sequelize } = require("sequelize");
const Task = require("../models/tasks");

exports.getMyPersonalTasks = async (user) => {
  if (!user?.id) throw new Error("UserId missing");

  const tasks = await Task.findAll({
    where: Sequelize.where(
      Sequelize.fn(
        "JSON_CONTAINS",
        Sequelize.col("assigneeIds"),
        JSON.stringify(user.id)   // 🔥 Important
      ),
      1
    ),
    order: [["createdAt", "DESC"]],
  });

  return tasks;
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
// services/task.service.js

exports.getTaskDetail = async (taskId, user, token) => {
  const task = await taskRepo.findByIdWithRelations(taskId);
  if (!task) throw new Error("Task not found");

  const role = await getRoleSafe(task.projectId, user.id, token);

  const isAssignee = task.assigneeIds
    ?.map(String)
    .includes(String(user.id));

  if (role !== "TEAM_LEAD" && !isAssignee) {
    throw new Error("Access denied");
  }

  const [members, csfs] = await Promise.all([
    pisService.getProjectMembers(task.projectId, token),
    pisService.getProjectCSFs(task.projectId, token),
  ]);

  const assignees = members.filter(m =>
    task.assigneeIds?.map(String).includes(String(m.id))
  );

  const csf = csfs.find(c => c.id === task.csfId);

  return {
    ...task.toJSON(),
    assignees: assignees.map(a => ({
      id: a.id,
      name: a.name,
      role: a.role,
    })),
    csf: csf ? { id: csf.id, name: csf.objective || csf.name } : null,
    timeline: {
      start: task.startDate || task.createdAt,
      end: task.deadline,
      duration: Math.ceil(
        (new Date(task.deadline) - new Date(task.createdAt)) /
        (1000 * 60 * 60 * 24)
      ),
    },
  };
};


exports.convertOutcomeToSubtask = async (taskId, index, userId) => {
  // 1️⃣ Fetch parent task
  const parent = await Task.findByPk(taskId);

  if (!parent) {
    throw new Error("Parent task not found");
  }

  // Must be a parent task
  if (parent.level !== 0) {
    throw new Error("Only parent tasks have expected outcomes");
  }

  // 2️⃣ Permission: only assignees can break outcomes
  if (!parent.assigneeIds.includes(userId)) {
    throw new Error("You are not assigned to this task");
  }

  // 3️⃣ Validate outcome index
  const outcome = parent.expectedOutcome[index];
  if (!outcome) {
    throw new Error("Invalid outcome index");
  }

  // 4️⃣ Prevent duplicate subtask creation
  const existing = await Task.findOne({
    where: {
      parentTaskId: parent.id,
      derivedFromOutcomeIndex: index,
    },
  });

  if (existing) {
    throw new Error("This outcome is already converted to a subtask");
  }

  // 5️⃣ Create subtask
  const subtask = await Task.create({
    projectId: parent.projectId,
    csfId: parent.csfId,
    creatorId: userId,
    assigneeIds: [userId],
    title: outcome,
    description: `Derived from outcome of parent task: ${parent.title}`,
    priority: parent.priority,
    parentTaskId: parent.id,
    level: parent.level + 1,
    derivedFromOutcomeIndex: index,
    deadline: parent.deadline,
    status: "ASSIGNED",
  });

  return subtask;
};

/* ===============================================
   GET SUBTASKS
=============================================== */
exports.getSubtasks = async (taskId) => {
  const parent = await Task.findByPk(taskId);
  if (!parent) throw new Error("Parent task not found");

  return await Task.findAll({
    where: { parentTaskId: taskId },
    order: [["createdAt", "ASC"]],
  });
};

/* ===============================================
   GET OUTCOME STATUS
=============================================== */
exports.getOutcomeStatus = async (taskId) => {
  const parent = await Task.findByPk(taskId);
  if (!parent) throw new Error("Task not found");

  if (parent.level !== 0) {
    throw new Error("Only parent tasks have outcomes");
  }

  const subtasks = await Task.findAll({
    where: { parentTaskId: taskId },
  });

  return parent.expectedOutcome.map((text, index) => {
    const sub = subtasks.find(
      (t) => t.derivedFromOutcomeIndex === index
    );

    return {
      index,
      text,
      converted: !!sub,
      subtaskId: sub?.id || null,
      subtaskStatus: sub?.status || null,
      subtaskProgress: sub?.progress || null,
    };
  });
};

// const { Task } = require("../models");
// const { saveTaskVersion } = require("../utils/taskversion.utils");
// const { canTransition } = require("../engine/workflow.engine");

// exports.performTaskAction = async (taskId, action, user, role, payload = {}) => {
//   const task = await Task.findByPk(taskId);
//   if (!task) throw new Error("Task not found");

//   const currentStatus = task.status;
//   let nextStatus = currentStatus; // some actions don't change state

//   /* =====================================================
//      1️⃣ ROLE PERMISSIONS
//   ===================================================== */
//   const isAssignee = task.assigneeIds.includes(user.id);

//   const permissionMap = {
//     ACCEPT: () => isAssignee,
//     START: () => isAssignee,
//     SUBMIT: () => isAssignee,
//     BLOCK: () => isAssignee,
//     NEGOTIATE: () => isAssignee,

//     APPROVE: () => role === "TEAM_LEAD",
//     REJECT: () => role === "TEAM_LEAD",
//     REASSIGN: () => role === "TEAM_LEAD",
//     EXTEND_DEADLINE: () => role === "TEAM_LEAD",
//   };

//   if (!permissionMap[action] || !permissionMap[action]()) {
//     throw new Error("Not authorized for this action");
//   }

//   /* =====================================================
//      2️⃣ DETERMINE NEXT STATUS
//   ===================================================== */
//   const transitionMap = {
//     ACCEPT: "ACCEPTED",
//     START: "IN_PROGRESS",
//     SUBMIT: "UNDER_REVIEW",
//     APPROVE: "COMPLETED",
//     REJECT: "IN_PROGRESS",
//     BLOCK: "BLOCKED",
//     NEGOTIATE: "NEGOTIATION",
//     REASSIGN: "ASSIGNED",
//   };

//   if (transitionMap[action]) {
//     nextStatus = transitionMap[action];
//   }

//   if (!canTransition(currentStatus, nextStatus)) {
//     throw new Error(`Cannot move from ${currentStatus} to ${nextStatus}`);
//   }

//   /* =====================================================
//      3️⃣ SAVE VERSION BEFORE CHANGE
//   ===================================================== */
//   await saveTaskVersion(task, user.id, `${action}: ${currentStatus} → ${nextStatus}`);

//   /* =====================================================
//      4️⃣ ACTION SIDE EFFECTS
//   ===================================================== */

//   // 🔁 Reassign
//   if (action === "REASSIGN") {
//     if (!payload.assigneeIds?.length) throw new Error("New assignees required");
//     task.assigneeIds = payload.assigneeIds;
//   }

//   // ⏳ Extend deadline
//   if (action === "EXTEND_DEADLINE") {
//     if (!payload.deadline) throw new Error("New deadline required");
//     task.deadline = payload.deadline;
//   }

//   // 🧾 Reasons / notes
//   if (action === "REJECT") {
//     task.rejectionReason = payload.reason || null;
//   }

//   if (action === "BLOCK") {
//     task.blockReason = payload.reason || null;
//   }

//   if (action === "NEGOTIATE") {
//     task.negotiationReason = payload.reason || null;
//   }

//   // 📤 Submission metadata
//   if (action === "SUBMIT") {
//     task.submittedAt = new Date();
//   }

//   // ⏱ Timestamps
//   if (action === "ACCEPT") task.acceptedAt = new Date();
//   if (action === "START") task.startedAt = new Date();
//   if (action === "APPROVE") task.completedAt = new Date();

//   /* =====================================================
//      5️⃣ UPDATE STATUS & AUDIT
//   ===================================================== */
//   task.status = nextStatus;
//   task.lastUpdatedBy = user.id;
//   task.lastAction = action;

//   await task.save();

//   return task;
// };
