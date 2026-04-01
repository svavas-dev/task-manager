const taskRepo = require("../repository/task.repo");
const pisService = require("./external/pis.service");

/* =====================================================
   SAFE ROLE FETCH WRAPPER
===================================================== */
const getUserRoleInProject = async (req, res) => {
  try {
    const projectId = req.params.projectId;
    const userId = req.user.id;

    if (!projectId || !userId) {
      return res.status(400).json({
        message: "projectId & userId required"
      });
    }

    const roleRecord = await ProjectTeam.findOne({
      where: { projectId, userId },
      attributes: ["projectRole", "role", "category"],
    });

    if (!roleRecord) {
      return res.status(404).json({
        projectRole: null,
        role: null,
        category: null
      });
    }

    return res.status(200).json({
      projectRole: roleRecord.projectRole, // 🔥 authority
      role: roleRecord.role,               // 🔥 functional role
      category: roleRecord.category        // 🔥 grouping
    });

  } catch (err) {
    console.error("GET USER ROLE FAILED:", err);
    return res.status(500).json({
      message: "Role fetch failed"
    });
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
    if (role !== "LEADER") throw new Error("Only team leaders can create tasks");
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
 deadline: data.deadline,}
;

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
    if (role !== "LEADER") {
      throw new Error("Only leaders can view all tasks");
    }

    /* 1️⃣ Fetch raw tasks */
    const tasks = await taskRepo.findByProject(projectId);

    /* 2️⃣ Fetch enrichment data */
    const [members, csfs] = await Promise.all([
      pisService.getProjectMembers(projectId, token),
      pisService.getProjectCSFs(projectId, token),
    ]);

    const taskMap = {};
    const rootTasks = [];

    tasks.forEach((task) => {
      const taskAssigneeIds = task.assigneeIds || [];

      const assignees = members
        .filter((m) =>
          taskAssigneeIds.map(String).includes(String(m.id))
        )
        .map((m) => ({
          id: m.id,
          name: m.name,
          role: m.role,
        }));

      const csf = csfs.find((c) => c.id === task.csfId);

      taskMap[task.id] = {
        id: task.id,
        title: task.title,
        description: task.description,
        expectedOutcome: task.expectedOutcome,

        status: task.status.toLowerCase().replace(/_/g, "-"),
        priority: task.priority.toLowerCase(),

        // 🔥 STANDARDIZED
        assigneeIds: taskAssigneeIds,
        assignees: assignees,

        startDate: task.startDate,
        deadline: task.deadline,

        csf: csf
          ? { id: csf.id, name: csf.objective || csf.name }
          : null,

        level: task.level,
        parentTaskId: task.parentTaskId,

        createdAt: task.createdAt,
        updatedAt: task.updatedAt,

        subtasks: [],
      };
    });

    /* 4️⃣ Build hierarchy */
    Object.values(taskMap).forEach((task) => {
      if (task.parentTaskId && taskMap[task.parentTaskId]) {
        taskMap[task.parentTaskId].subtasks.push(task);
      } else {
        rootTasks.push(task);
      }
    });

    return rootTasks;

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

  const taskMap = {};
  const result = [];

  // 1️⃣ Normalize tasks
  tasks.forEach(t => {
    taskMap[t.id] = {
      id: t.id,
      projectId: t.projectId,
      csfId: t.csfId,
      creatorId: t.creatorId,
      title: t.title,
      description: t.description,
      expectedOutcome: t.expectedOutcome || [],
      priority: t.priority,
      status: t.status,
      progress: t.progress || 0,
      isAtRisk: t.isAtRisk,
      deadline: t.deadline,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      parentTaskId: t.parentTaskId,
      level: t.level,
      subtasks: [],
    };
  });

  // 2️⃣ Attach subtasks IF parent also assigned
  Object.values(taskMap).forEach(task => {
    if (task.parentTaskId && taskMap[task.parentTaskId]) {
      taskMap[task.parentTaskId].subtasks.push(task);
    }
  });

  // 3️⃣ Decide what becomes top-level in My Tasks
  Object.values(taskMap).forEach(task => {
    const parentAlsoAssigned = task.parentTaskId && taskMap[task.parentTaskId];

    if (!task.parentTaskId || !parentAlsoAssigned) {
      result.push(task);
    }
  });

  return result;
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
        JSON.stringify(user.id)
      ),
      1
    ),
    order: [["createdAt", "DESC"]],
    raw: true
  });

  const taskMap = {};
  const result = [];

  // 1️⃣ Normalize
  tasks.forEach(t => {
    taskMap[t.id] = {
      ...t,
      expectedOutcome: t.expectedOutcome || [],
      progress: t.progress || 0,
      isAtRisk: t.isAtRisk || false,
      subtasks: []
    };
  });

  // 2️⃣ Attach children if parent is also assigned
  Object.values(taskMap).forEach(task => {
    if (task.parentTaskId && taskMap[task.parentTaskId]) {
      taskMap[task.parentTaskId].subtasks.push(task);
    }
  });

  // 3️⃣ Determine top-level tasks
  Object.values(taskMap).forEach(task => {
    const parentAssigned = task.parentTaskId && taskMap[task.parentTaskId];

    if (!task.parentTaskId || !parentAssigned) {
      result.push(task);
    }
  });

  return result;
};


/* =====================================================
   GET TASKS BY STATUS
===================================================== */
exports.getTasksByStatus = async (projectId, status, user, token) => {
  try {
    const role = await getRoleSafe(projectId, user.id, token);
    if (!role) throw new Error("User not part of project");

    if (role === "LEADER") {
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

  if (role !== "LEADER" && !isAssignee) {
    throw new Error("Access denied");
  }

  const [members, csfs, subtasks, parentTask] = await Promise.all([
    pisService.getProjectMembers(task.projectId, token),
    pisService.getProjectCSFs(task.projectId, token),
    Task.findAll({ where: { parentTaskId: task.id }, raw: true }),
    task.parentTaskId
      ? Task.findByPk(task.parentTaskId, { raw: true })
      : null,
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

    parentTask: parentTask
      ? {
          id: parentTask.id,
          title: parentTask.title,
          status: parentTask.status,
          progress: parentTask.progress,
        }
      : null,

    subtasks: subtasks.map(st => ({
      id: st.id,
      title: st.title,
      status: st.status,
      progress: st.progress,
      isAtRisk: st.isAtRisk,
      deadline: st.deadline,
    })),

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



const sequelize = require("../config/db");

exports.convertOutcomeToSubtask = async (taskId, index, userId) => {
  return await sequelize.transaction(async (t) => {

    const parent = await Task.findByPk(taskId, { transaction: t, lock: true });
    if (!parent) throw new Error("Parent task not found");

    if (parent.level !== 0)
      throw new Error("Only parent tasks have expected outcomes");

    if (!parent.assigneeIds.includes(userId))
      throw new Error("You are not assigned to this task");

    if (!Array.isArray(parent.expectedOutcome))
      throw new Error("Task outcomes are not structured correctly");

    const outcome = String(parent.expectedOutcome[index] || "").trim();
    if (!outcome) throw new Error("Invalid outcome index");

    const existing = await Task.findOne({
      where: {
        parentTaskId: parent.id,
        derivedFromOutcomeIndex: index,
      },
      transaction: t,
      lock: true
    });

    if (existing)
      throw new Error("This outcome is already converted to a subtask");

    const subtask = await Task.create({
      projectId: parent.projectId,
      csfId: parent.csfId,
      creatorId: userId,
      assigneeIds: [userId],
      title: outcome,
      description: `Derived from outcome of parent task: ${parent.title}`,
      priority: parent.priority,
      parentTaskId: parent.id,
      level: 1,
      derivedFromOutcomeIndex: index,
      deadline: parent.deadline,
      status: "ASSIGNED",
      expectedOutcome: [],
      progress: 0,
      isAtRisk: false
    }, { transaction: t });

    // 🔥 Sync parent after adding child
    await syncParentFromSubtasks(parent.id);

    return subtask;
  });
};

/* ===============================================
   GET SUBTASKS
=============================================== */
exports.getSubtasks = async (taskId, user, token) => {
  console.log("GET SUBTASKS SERVICE");

  const subtasks = await Task.findAll({
    where: { parentTaskId: taskId },
    raw: true,
  });

  console.log("DB Subtasks Found:", subtasks.length);

  return subtasks.map(st => ({
    id: st.id,
    title: st.title,
    description: st.description,
    status: st.status,
    assigneeIds: st.assigneeIds,
    deadline: st.deadline,
    progress: st.progress,
    isAtRisk: st.isAtRisk,
    parentTaskId: st.parentTaskId,
  }));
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

exports.applyActionEffects = async (task, action, payload, user) => {
  switch (action) {

    /* ==========================
       🟢 SUBTASK: SUBMIT WORK
    ========================== */
    case "SUBMIT_WORK": {

      if (!payload?.workDescription)
        throw new Error("Work description required");

      const lastSubmission = await TaskSubmission.findOne({
        where: { taskId: task.id },
        order: [["versionNumber", "DESC"]],
      });

      const nextVersion = lastSubmission
        ? lastSubmission.versionNumber + 1
        : 1;

      const submission = await TaskSubmission.create({
        taskId: task.id,
        submittedBy: user.id,
        versionNumber: nextVersion,
        description: payload.workDescription,
      });

      if (payload.attachments?.length) {
        for (const file of payload.attachments) {
          await TaskAttachment.create({
            taskId: task.id,               // 🔥 required
            submissionId: submission.id,
            fileName: file.originalname,
            fileUrl: file.path,
            uploadedBy: user.id,
          });
        }
      }

      task.submittedAt = new Date();
      break;
    }

    /* ==========================
       🏁 PARENT: MARK AS DONE
    ========================== */
    case "MARK_AS_DONE": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🏁 PARENT TASK MARKED AS DONE`,
      });
      break;
    }

    /* ==========================
       🔍 MOVE TO REVIEW
    ========================== */
    case "MOVE_TO_REVIEW": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🔍 TASK MOVED TO REVIEW`,
      });
      break;
    }

    /* ==========================
       ✅ APPROVE WORK
    ========================== */
    case "APPROVE_WORK": {

      const latestSubmission = await TaskSubmission.findOne({
        where: { taskId: task.id, status: "PENDING" },
        order: [["versionNumber", "DESC"]],
      });

      if (!latestSubmission)
        throw new Error("No pending submission found");

      latestSubmission.status = "APPROVED";
      latestSubmission.reviewedBy = user.id;
      latestSubmission.reviewedAt = new Date();
      await latestSubmission.save();

      break;
    }

    /* ==========================
       🔁 REJECT WORK
    ========================== */
    case "REJECT_WORK": {

      const latestSubmission = await TaskSubmission.findOne({
        where: { taskId: task.id, status: "PENDING" },
        order: [["versionNumber", "DESC"]],
      });

      if (!latestSubmission)
        throw new Error("No pending submission found");

      latestSubmission.status = "REJECTED";
      latestSubmission.reviewedBy = user.id;
      latestSubmission.reviewComment = payload?.reason || "Rework required";
      latestSubmission.reviewedAt = new Date();
      await latestSubmission.save();

      break;
    }

    /* ==========================
       🔄 REOPEN TASK
    ========================== */
    case "REOPEN_TASK": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🔄 TASK REOPENED FOR REWORK`,
      });
      break;
    }

    /* ==========================
       🔴 BLOCKER
    ========================== */
    case "RAISE_BLOCKER": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🚫 BLOCKER RAISED\nReason: ${payload.reason}\nDetails: ${payload.details}`,
      });
      task.isAtRisk = true;
      break;
    }

    /* ==========================
       🟠 NEGOTIATION
    ========================== */
    case "NEGOTIATE": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🤝 NEGOTIATION REQUEST\nReason: ${payload.reason}\nProposed Deadline: ${payload.suggestedDeadline}`,
      });
      break;
    }

    /* ==========================
       ❌ REJECT TASK (initial)
    ========================== */
    case "REJECT_TASK": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `❌ TASK REJECTED\nReason: ${payload.reason}`,
      });
      break;
    }
  }
};

exports.getUpcomingMilestones = async () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const fiveDaysLater = new Date(today);
  fiveDaysLater.setDate(today.getDate() + 5);

  const tasks = await Task.findAll({
    where: {
      deadline: {
        [Op.between]: [today, fiveDaysLater],
      },
      parentTaskId: null, // optional: exclude subtasks
      status: {
        [Op.notIn]: ["COMPLETED", "FAILED", "MISSED"],
      },
    },
    attributes: ["id", "title", "deadline"],
    order: [["deadline", "ASC"]],
    raw: true,
  });

  return tasks.map(task => {
    const deadline = new Date(task.deadline);
    deadline.setHours(0, 0, 0, 0);

    const diffTime = deadline - today;
    const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    let status = "on_track";

    if (daysLeft <= 2) {
      status = "at_risk";
    }

    return {
      id: task.id,
      title: task.title,
      dueDate: task.deadline, // 👈 send as dueDate to frontend if you want
      daysLeft,
      status,
    };
  });
};
