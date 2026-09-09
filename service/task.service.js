const taskRepo = require("../repository/task.repo");
const pisService = require("./external/pis.service");
const { op } = require("sequelize");

/* =====================================================
   SAFE ROLE FETCH WRAPPER
===================================================== */
const getRoleSafe = async (projectId, userId, token) => {
  if (!projectId || !userId) {
    throw new Error("ProjectId or UserId missing");
  }

  try {
    const roleData = await pisService.getUserRoleInProject(projectId, token);

    console.log("🔎 ROLE DATA FROM PIS:", roleData);

    let projectRole;

    if (typeof roleData === "string") {
      console.warn("⚠️ Wrong response shape, got:", roleData);

      if (roleData.toLowerCase() === "owner") {
        projectRole = "LEADER";
      }
    } else {
      projectRole = roleData?.projectRole;
    }

    console.log("✅ FINAL PROJECT ROLE:", projectRole);

    if (!projectRole) {
      throw new Error("User not part of project");
    }

    return String(projectRole).toUpperCase();

  } catch (err) {
    console.error("PIS ROLE CHECK FAILED:", err.message);
    throw new Error("Authorization service unavailable");
  }
};
/* =====================================================
   CREATE TASK
===================================================== */
exports.createTask = async (data, user, token) => {
  console.log("projectId:", data.projectId, typeof data.projectId);
  console.log("eventId:", data.eventId, typeof data.eventId);
  console.log("teamId:", data.teamId, typeof data.teamId);
  console.log("targetId:", data.targetId, typeof data.targetId);
  console.log("targetType:", data.targetType);
  console.log("context:", data.context);
  console.log("creator:", user?.id);

  try {
    if (!user?.id) {
      throw new Error("User info missing");
    }

    // Detect whether this is a Hackathon/Event task
    const isEventTask =
      data.context === "EVENT" ||
      Boolean(data.eventId || data.teamId);

    // =====================================
    // PIS TASK
    // =====================================

    if (!isEventTask) {
      if (!data.projectId || !data.targetId || !data.targetType) {
        throw new Error(
          "ProjectId, TargetId and TargetType are required for PIS tasks"
        );
      }

      // Validate target using PIS
      await pisService.validateTaskTarget(
        data.projectId,
        data.targetId,
        data.targetType,
        token
      );

      // Check PIS project role
      const role = await getRoleSafe(
        data.projectId,
        user.id,
        token
      );

      if (!role) {
        throw new Error("User not part of project");
      }

      if (role !== "LEADER") {
        throw new Error("Only team leaders can create tasks");
      }
    }

    // =====================================
    // EVENT / HACKATHON TASK
    // =====================================

    if (isEventTask) {
      if (!data.eventId || !data.teamId) {
        throw new Error(
          "EventId and TeamId are required for EVENT tasks"
        );
      }

      // IMPORTANT:
      // Do NOT call PIS validation or PIS role check
      // for EVENT tasks.
    }

    console.log("🧪 FULL REQUEST BODY:", data);

    // =====================================
    // TASK PAYLOAD
    // =====================================

    const payload = {
      title: data.title,

      description: data.description,

      expectedOutcome: data.expectedOutcome || [],

      // Project identifier: contains PIS projectId for standard projects, OR teamId for hackathons
      projectId: isEventTask ? (data.teamId || data.projectId) : data.projectId,

      // EVENT fields
      eventId: isEventTask ? data.eventId : null,
      teamId: isEventTask ? (data.teamId || data.projectId) : null,

      // Task context
      context: isEventTask ? "EVENT" : "PIS",

      // PIS strategic target
      // EVENT tasks don't have KRA/SUB_KRA
      targetId: isEventTask ? null : data.targetId,
      targetType: isEventTask ? null : data.targetType,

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

      parentTaskId: data.parentTaskId || null,

      startDate: data.startDate,

      deadline: data.deadline,
    };

    console.log("📝 FINAL TASK PAYLOAD:", payload);

    return await taskRepo.create(payload);

  } catch (err) {
    console.error(
      "CREATE TASK SERVICE ERROR:",
      err.message
    );

    throw err;
  }
};
/* =====================================================
   GET ALL PROJECT TASKS
===================================================== */
exports.getAllProjectTasks = async (
  workspaceId,
  user,
  token,
  context = "PIS"
) => {
  console.log(
    "\n================ SERVICE: getAllProjectTasks ================"
  );

  try {
    if (!user?.id) {
      throw new Error("User missing");
    }

    const isEventTask = context === "EVENT";

    // =====================================================
    // 1. ROLE CHECK
    // =====================================================

    let role;

    if (!isEventTask) {
      // PIS role check
      role = await getRoleSafe(
        workspaceId,
        user.id,
        token
      );

      if (role !== "LEADER") {
        throw new Error(
          "Only leaders can view all tasks"
        );
      }
    } else {
      // EVENT:
      // Do NOT call PIS.
      //
      // Event/team authorization should be handled
      // through your Event/Hackathon service.
      //
      // Add the EVENT role check here once that
      // service/function is available.
    }

    // =====================================================
    // 2. FETCH TASKS
    // =====================================================

    let tasks;

    if (isEventTask) {
      // EVENT tasks are identified by teamId
      tasks = await taskRepo.findByTeam(workspaceId);
    } else {
      // PIS tasks are identified by projectId
      tasks = await taskRepo.findByProject(workspaceId);
    }

    // =====================================================
    // 3. FETCH ENRICHMENT DATA
    // =====================================================

    let members = [];
    let targets = [];

    if (!isEventTask) {
      // PIS enrichment
      [members, targets] = await Promise.all([
        pisService.getProjectMembers(
          workspaceId,
          token
        ),

        pisService.getProjectTaskTargets(
          workspaceId,
          token
        ),
      ]);
    } else {
      // EVENT enrichment
      //
      // Do NOT call PIS.
      //
      // Replace this with your Event/Hackathon
      // service when we have its function available.
      members = [];
      targets = [];
    }

    // =====================================================
    // 4. BUILD TASK HIERARCHY
    // =====================================================

    const taskMap = {};
    const rootTasks = [];

    tasks.forEach((task) => {
      const taskAssigneeIds =
        task.assigneeIds || [];

      // ===================================================
      // ASSIGNEES
      // ===================================================

      const assignees = members
        .filter((m) =>
          taskAssigneeIds
            .map(String)
            .includes(String(m.id))
        )
        .map((m) => ({
          id: m.id,
          name: m.name,
          role: m.role,
        }));

      // ===================================================
      // STRATEGIC TARGET
      // ===================================================

      const target = !isEventTask
        ? targets.find(
            (t) =>
              t.id === task.targetId &&
              t.type === task.targetType
          )
        : null;

      // ===================================================
      // NORMALIZED TASK
      // ===================================================

      taskMap[task.id] = {
        id: task.id,

        // Context information
        context: task.context,

        projectId: task.projectId,
        eventId: task.eventId,
        teamId: task.teamId,

        title: task.title,

        description:
          task.description,

        expectedOutcome:
          task.expectedOutcome,

        status: task.status
          .toLowerCase()
          .replace(/_/g, "-"),

        priority:
          task.priority.toLowerCase(),

        // Assignment
        assigneeIds:
          taskAssigneeIds,

        assignees,

        // Timeline
        startDate:
          task.startDate,

        deadline:
          task.deadline,

        // Strategic Target
        //
        // PIS → target object
        // EVENT → null
        target: target
          ? {
              id: target.id,
              type: target.type,
              title: target.title,
              parentId:
                target.parentId,
              parentTitle:
                target.parentTitle,
              csfId:
                target.csfId,
              csfObjective:
                target.csfObjective,
              level:
                target.level,
            }
          : null,

        // Task hierarchy
        level:
          task.level,

        parentTaskId:
          task.parentTaskId,

        createdAt:
          task.createdAt,

        updatedAt:
          task.updatedAt,

        subtasks: [],
      };
    });

    // =====================================================
    // 5. BUILD PARENT → SUBTASK HIERARCHY
    // =====================================================

    Object.values(taskMap).forEach(
      (task) => {
        if (
          task.parentTaskId &&
          taskMap[task.parentTaskId]
        ) {
          taskMap[
            task.parentTaskId
          ].subtasks.push(task);
        } else {
          rootTasks.push(task);
        }
      }
    );

    // =====================================================
    // 6. RETURN
    // =====================================================

    return rootTasks;

  } catch (err) {
    console.error(
      "💥 GET ALL TASKS SERVICE ERROR:",
      err.message
    );

    throw err;
  }
};
/* =====================================================
   GET MY ASSIGNED TASKS
===================================================== */
exports.getMyAssignedTasks = async (
  workspaceId,
  user,
  token,
  context = "PIS"
) => {
  try {
    if (!user?.id) {
      throw new Error("User missing");
    }

    const isEventTask = context === "EVENT";

    // =====================================
    // ROLE / MEMBERSHIP CHECK
    // =====================================

    if (!isEventTask) {
      // PIS role check
      const role = await getRoleSafe(
        workspaceId,
        user.id,
        token
      );

      if (!role) {
        throw new Error(
          "User not part of project"
        );
      }
    } else {
      // EVENT:
      // Do NOT call PIS.
      //
      // Event/team membership or role validation
      // should be handled by the Event/Hackathon
      // authorization flow.
    }

    // =====================================
    // FETCH ASSIGNED TASKS
    // =====================================

    let tasks;

    if (isEventTask) {
      // EVENT tasks are associated with teamId
      tasks = await taskRepo.findAssignedTasksByTeam(
        workspaceId,
        user.id
      );
    } else {
      // Existing PIS behavior
      tasks = await taskRepo.findAssignedTasks(
        workspaceId,
        user.id
      );
    }

    // =====================================
    // ONLY ACTIVE MEMBER WORKBOARD TASKS
    // =====================================

    const allowedStatuses = [
      "ASSIGNED",
      "ACCEPTED",
      "IN_PROGRESS",
      "SUBMITTED",
      "UNDER_REVIEW",
      "BLOCKED",
      "BLOCKER_PENDING_APPROVAL",
      "NEGOTIATION",
    ];

    const filteredTasks = tasks.filter((t) =>
      allowedStatuses.includes(
        String(t.status).toUpperCase()
      )
    );

    const taskMap = {};
    const result = [];

    // =====================================
    // NORMALIZE TASKS
    // =====================================

    filteredTasks.forEach((t) => {
      taskMap[t.id] = {
        id: t.id,

        // Context
        context: t.context,

        // PIS / EVENT identifiers
        projectId: t.projectId,
        eventId: t.eventId,
        teamId: t.teamId,

        // Strategic Target
        // NULL for EVENT tasks
        targetId: t.targetId,
        targetType: t.targetType,

        creatorId: t.creatorId,

        title: t.title,

        description: t.description,

        expectedOutcome:
          t.expectedOutcome || [],

        priority: t.priority,

        status: t.status,

        progress: t.progress || 0,

        isAtRisk: t.isAtRisk,

        startDate: t.startDate,

        deadline: t.deadline,

        createdAt: t.createdAt,

        updatedAt: t.updatedAt,

        parentTaskId: t.parentTaskId,

        level: t.level,

        subtasks: [],
      };
    });

    // =====================================
    // ATTACH SUBTASKS
    // =====================================

    Object.values(taskMap).forEach(
      (task) => {
        if (
          task.parentTaskId &&
          taskMap[task.parentTaskId]
        ) {
          taskMap[
            task.parentTaskId
          ].subtasks.push(task);
        }
      }
    );

    // =====================================
    // RETURN TOP LEVEL TASKS ONLY
    // =====================================

    Object.values(taskMap).forEach(
      (task) => {
        const parentAlsoAssigned =
          task.parentTaskId &&
          taskMap[task.parentTaskId];

        if (
          !task.parentTaskId ||
          !parentAlsoAssigned
        ) {
          result.push(task);
        }
      }
    );

    return result;

  } catch (err) {
    console.error(
      "GET MY ASSIGNED TASKS SERVICE ERROR:",
      err.message
    );

    throw err;
  }
};
/* =====================================================
   GET PERSONAL TASKS FOR USER DASH
===================================================== */
const { Op, Sequelize } = require("sequelize");
const Task = require("../models/tasks");

exports.getMyPersonalTasks = async (user) => {
  if (!user?.id) {
    throw new Error("UserId missing");
  }

  // =====================================
  // MEMBER ACTIVE TASKS ONLY
  // =====================================

  const allowedStatuses = [
    "ASSIGNED",
    "ACCEPTED",
    "IN_PROGRESS",
    "SUBMITTED",
    "UNDER_REVIEW",
  ];

  const tasks = await Task.findAll({
    where: {
      [Op.and]: [
        Sequelize.where(
          Sequelize.fn(
            "JSON_CONTAINS",
            Sequelize.col("assigneeIds"),
            JSON.stringify(user.id)
          ),
          1
        ),
        {
          status: {
            [Op.in]: allowedStatuses,
          },
        },
      ],
    },

    order: [
      ["createdAt", "DESC"],
    ],

    raw: true,
  });

  const taskMap = {};
  const result = [];

  // =====================================
  // NORMALIZE
  // =====================================

  tasks.forEach((t) => {
    taskMap[t.id] = {
      ...t,

      // These are already included through ...t,
      // but keeping them explicit makes the
      // PIS / EVENT distinction clear.
      context: t.context,
      projectId: t.projectId,
      eventId: t.eventId,
      teamId: t.teamId,

      expectedOutcome:
        t.expectedOutcome || [],

      progress:
        t.progress || 0,

      isAtRisk:
        t.isAtRisk || false,

      subtasks: [],
    };
  });

  // =====================================
  // ATTACH CHILDREN
  // =====================================

  Object.values(taskMap).forEach((task) => {
    if (
      task.parentTaskId &&
      taskMap[task.parentTaskId]
    ) {
      taskMap[
        task.parentTaskId
      ].subtasks.push(task);
    }
  });

  // =====================================
  // TOP LEVEL ONLY
  // =====================================

  Object.values(taskMap).forEach((task) => {
    const parentAssigned =
      task.parentTaskId &&
      taskMap[task.parentTaskId];

    if (
      !task.parentTaskId ||
      !parentAssigned
    ) {
      result.push(task);
    }
  });

  return result;
};


/* =====================================================
   GET TASKS BY STATUS
===================================================== */
exports.getTasksByStatus = async (projectId, status, user, token, context = "PIS") => {
  try {
    const isEventTask = context === "EVENT";

    if (isEventTask) {
      return await taskRepo.findByTeamAndStatus(projectId, status);
    }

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

  if (!task) {
    throw new Error("Task not found");
  }

  const isEventTask = task.context === "EVENT";

  // =====================================================
  // ROLE / ACCESS CHECK
  // =====================================================

  let role = null;

  if (!isEventTask) {
    // PIS task → use existing PIS role check
    role = await getRoleSafe(
      task.projectId,
      user.id,
      token
    );
  } else {
    // EVENT task → DO NOT call PIS
    //
    // Event/team authorization should be handled
    // by your Event/Hackathon authorization flow.
  }

  const isAssignee = task.assigneeIds
    ?.map(String)
    .includes(String(user.id));

  // For PIS:
  //   Leader OR assignee can access
  //
  // For EVENT:
  //   Currently assignee access is allowed.
  //   Add your EVENT leader/mentor role check here
  //   once the Event authorization service is available.

  if (!isEventTask) {
    if (role !== "LEADER" && !isAssignee) {
      throw new Error("Access denied");
    }
  }

  // =====================================================
  // FETCH MEMBERS / TARGETS / SUBTASKS / PARENT
  // =====================================================

  let members = [];
  let targets = [];

  if (isEventTask) {
    // EVENT TASK
    //
    // Do NOT call PIS.
    //
    // Add Event/Hackathon member lookup here when
    // your Event service function is available.

    members = [];
    targets = [];
  } else {
    // PIS TASK
    [members, targets] = await Promise.all([
      pisService.getProjectMembers(
        task.projectId,
        token
      ),

      pisService.getProjectTaskTargets(
        task.projectId,
        token
      ),
    ]);
  }

  // Subtasks and parent task are independent
  // of PIS / EVENT context.
  const [subtasks, parentTask] = await Promise.all([
    Task.findAll({
      where: {
        parentTaskId: task.id,
      },
      raw: true,
    }),

    task.parentTaskId
      ? Task.findByPk(
          task.parentTaskId,
          {
            raw: true,
          }
        )
      : null,
  ]);

  // =====================================================
  // ASSIGNEES
  // =====================================================

  const assignees = members.filter((m) =>
    task.assigneeIds
      ?.map(String)
      .includes(String(m.id))
  );

  // =====================================================
  // STRATEGIC TARGET
  // =====================================================

  // EVENT tasks have no KRA / SUB_KRA target
  const target = isEventTask
    ? null
    : targets.find(
        (t) =>
          t.id === task.targetId &&
          t.type === task.targetType
      );

  // =====================================================
  // RESPONSE
  // =====================================================

  return {
    ...task.toJSON(),

    // Explicit context information
    context: task.context,
    projectId: task.projectId,
    eventId: task.eventId,
    teamId: task.teamId,

    assignees: assignees.map((a) => ({
      id: a.id,
      name: a.name,
      role: a.role,
    })),

    // PIS → target object
    // EVENT → null
    target: target
      ? {
          id: target.id,
          type: target.type,
          title: target.title,
          parentId: target.parentId,
          parentTitle: target.parentTitle,
          csfId: target.csfId,
          csfObjective: target.csfObjective,
          level: target.level,
        }
      : null,

    parentTask: parentTask
      ? {
          id: parentTask.id,
          title: parentTask.title,
          status: parentTask.status,
          progress: parentTask.progress,
        }
      : null,

    subtasks: subtasks.map((st) => ({
      id: st.id,
      title: st.title,
      status: st.status,
      progress: st.progress,
      isAtRisk: st.isAtRisk,
      deadline: st.deadline,
    })),

    timeline: {
      start:
        task.startDate ||
        task.createdAt,

      end: task.deadline,

      duration: Math.ceil(
        (new Date(task.deadline) -
          new Date(task.createdAt)) /
          (1000 * 60 * 60 * 24)
      ),
    },
  };
};



const sequelize = require("../config/db");

exports.convertOutcomeToSubtask = async (
  taskId,
  index,
  userId
) => {
  return await sequelize.transaction(
    async (t) => {
      const parent = await Task.findByPk(taskId, {
        transaction: t,
        lock: true,
      });

      if (!parent) {
        throw new Error("Parent task not found");
      }

      if (parent.level !== 0) {
        throw new Error(
          "Only parent tasks have expected outcomes"
        );
      }

      if (!parent.assigneeIds.includes(userId)) {
        throw new Error(
          "You are not assigned to this task"
        );
      }

      if (!Array.isArray(parent.expectedOutcome)) {
        throw new Error(
          "Task outcomes are not structured correctly"
        );
      }

      const outcome = String(
        parent.expectedOutcome[index] || ""
      ).trim();

      if (!outcome) {
        throw new Error("Invalid outcome index");
      }

      const existing = await Task.findOne({
        where: {
          parentTaskId: parent.id,
          derivedFromOutcomeIndex: index,
        },
        transaction: t,
        lock: true,
      });

      if (existing) {
        throw new Error(
          "This outcome is already converted to a subtask"
        );
      }

      const subtask = await Task.create(
        {
          // =====================================
          // CONTEXT / OWNERSHIP
          // =====================================

          // PIS task → parent.projectId
          // EVENT task → null
          projectId: parent.projectId,

          // EVENT task → inherit event/team
          // PIS task → null
          eventId: parent.eventId,
          teamId: parent.teamId,

          // Preserve PIS / EVENT context
          context: parent.context,

          // =====================================
          // STRATEGIC TARGET
          // =====================================

          // PIS task → inherit target
          // EVENT task → null
          targetId: parent.targetId,
          targetType: parent.targetType,

          // =====================================
          // TASK DETAILS
          // =====================================

          creatorId: userId,

          assigneeIds: [userId],

          title: outcome,

          description:
            `Derived from outcome of parent task: ${parent.title}`,

          priority: parent.priority,

          // =====================================
          // HIERARCHY
          // =====================================

          parentTaskId: parent.id,

          level: 1,

          derivedFromOutcomeIndex: index,

          // =====================================
          // TIMELINE
          // =====================================

          startDate: parent.startDate,

          deadline: parent.deadline,

          // =====================================
          // INITIAL STATE
          // =====================================

          status: "ASSIGNED",

          expectedOutcome: [],

          progress: 0,

          isAtRisk: false,
        },
        {
          transaction: t,
        }
      );

      // Sync parent after adding child
      await syncParentFromSubtasks(parent.id);

      return subtask;
    }
  );
};

/* ===============================================
   GET SUBTASKS
=============================================== */
exports.getSubtasks = async (taskId, user, token) => {
  const subtasks = await Task.findAll({
    where: {
      parentTaskId: taskId,
    },
    raw: true,
  });

  return subtasks.map((st) => ({
    id: st.id,
    title: st.title,
    description: st.description,

    // Context
    context: st.context,
    projectId: st.projectId,
    eventId: st.eventId,
    teamId: st.teamId,

    // PIS target fields
    targetId: st.targetId,
    targetType: st.targetType,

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

  if (!parent) {
    throw new Error("Task not found");
  }

  if (parent.level !== 0) {
    throw new Error("Only parent tasks have outcomes");
  }

  const subtasks = await Task.findAll({
    where: {
      parentTaskId: taskId,
    },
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

      // Context information
      context: parent.context,
      projectId: parent.projectId,
      eventId: parent.eventId,
      teamId: parent.teamId,
    };
  });
};

exports.applyActionEffects = async (task, action, payload, user) => {
  switch (action) {

    /* ==========================
       🟢 SUBTASK: SUBMIT WORK
    ========================== */
    case "SUBMIT_WORK": {

      if (!payload?.workDescription?.trim()) {
        throw new Error("Work description required");
      }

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
        description: payload.workDescription.trim(),
        status: "PENDING",
      });

      if (payload.attachments?.length) {
        for (const file of payload.attachments) {
          await TaskAttachment.create({
            taskId: task.id,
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
        message: "🏁 PARENT TASK MARKED AS DONE",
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
        message: "🔍 TASK MOVED TO REVIEW",
      });

      break;
    }

    /* ==========================
       ✅ APPROVE WORK
    ========================== */
    case "APPROVE_WORK": {

      const latestSubmission = await TaskSubmission.findOne({
        where: {
          taskId: task.id,
          status: "PENDING",
        },
        order: [["versionNumber", "DESC"]],
      });

      if (!latestSubmission) {
        throw new Error("No pending submission found");
      }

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
        where: {
          taskId: task.id,
          status: "PENDING",
        },
        order: [["versionNumber", "DESC"]],
      });

      if (!latestSubmission) {
        throw new Error("No pending submission found");
      }

      latestSubmission.status = "REJECTED";
      latestSubmission.reviewedBy = user.id;
      latestSubmission.reviewComment =
        payload?.reason?.trim() || "Rework required";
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
        message: "🔄 TASK REOPENED FOR REWORK",
      });

      break;
    }

    /* ==========================
       🔴 BLOCKER
    ========================== */
    case "RAISE_BLOCKER": {

      if (!payload?.reason?.trim()) {
        throw new Error("Blocker reason required");
      }

      task.previousStatus = task.status;
      task.pauseReasonType = "BLOCKER";
      task.pauseReasonCode = payload.code || "GENERAL";
      task.pausedAt = new Date();
      task.resumedAt = null;

      task.blockReason = payload.reason.trim();
      task.isAtRisk = true;

      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message:
          `🚫 BLOCKER RAISED\n` +
          `Reason: ${payload.reason.trim()}\n` +
          `Code: ${payload.code || "GENERAL"}\n` +
          `Details: ${payload.details || "N/A"}`,
      });

      break;
    }

    /* ==========================
       🟠 NEGOTIATION
    ========================== */
    case "NEGOTIATE": {

      if (!payload?.reason?.trim()) {
        throw new Error("Negotiation reason required");
      }

      task.previousStatus = task.status;
      task.pauseReasonType = "NEGOTIATION";
      task.pauseReasonCode = payload.code || "DEADLINE_CHANGE";
      task.pausedAt = new Date();
      task.resumedAt = null;

      task.negotiationRequested = true;
      task.proposedDeadline = payload.proposedDeadline || null;

      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message:
          `🤝 NEGOTIATION REQUEST\n` +
          `Reason: ${payload.reason.trim()}\n` +
          `Code: ${payload.code || "DEADLINE_CHANGE"}\n` +
          `Proposed Deadline: ${payload.proposedDeadline || "Not Provided"}`,
      });

      break;
    }

    /* ==========================
       ✅ RESOLVE BLOCKER
    ========================== */
    case "RESOLVE_BLOCKER": {

      task.pauseReasonType = null;
      task.pauseReasonCode = null;
      task.blockReason = null;
      task.resumedAt = new Date();
      task.isAtRisk = false;
      task.previousStatus = null;

      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: "✅ BLOCKER RESOLVED",
      });

      break;
    }

    /* ==========================
       🤝 RESOLVE NEGOTIATION
    ========================== */
    case "RESOLVE_NEGOTIATION": {

      task.pauseReasonType = null;
      task.pauseReasonCode = null;
      task.resumedAt = new Date();
      task.negotiationRequested = false;
      task.previousStatus = null;

      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: "🤝 NEGOTIATION RESOLVED",
      });

      break;
    }

    /* ==========================
       ❌ REJECT TASK (INITIAL)
    ========================== */
    case "REJECT_TASK": {

      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `❌ TASK REJECTED\nReason: ${payload?.reason || "No reason provided"}`,
      });

      break;
    }

    default:
      break;
  }
};

exports.getUpcomingMilestones = async (
  workspaceId,
  context = "PIS"
) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const fiveDaysLater = new Date(today);
  fiveDaysLater.setDate(today.getDate() + 5);

  const isEventTask = context === "EVENT";

  const where = {
    deadline: {
      [Op.between]: [today, fiveDaysLater],
    },

    parentTaskId: null,

    status: {
      [Op.notIn]: [
        "COMPLETED",
        "FAILED",
        "MISSED",
      ],
    },
  };

  // PIS → filter by projectId
  // EVENT → filter by teamId
  if (isEventTask) {
    where.teamId = workspaceId;
  } else {
    where.projectId = workspaceId;
  }

  const tasks = await Task.findAll({
    where,

    attributes: [
      "id",
      "title",
      "deadline",
      "context",
      "projectId",
      "eventId",
      "teamId",
    ],

    order: [["deadline", "ASC"]],

    raw: true,
  });

  return tasks.map((task) => {
    const deadline = new Date(task.deadline);
    deadline.setHours(0, 0, 0, 0);

    const diffTime = deadline - today;

    const daysLeft = Math.ceil(
      diffTime / (1000 * 60 * 60 * 24)
    );

    let status = "on_track";

    if (daysLeft <= 2) {
      status = "at_risk";
    }

    return {
      id: task.id,
      title: task.title,
      dueDate: task.deadline,
      daysLeft,
      status,

      // Context information
      context: task.context,
      projectId: task.projectId,
      eventId: task.eventId,
      teamId: task.teamId,
    };
  });
};

/* =====================================================
   TASK DROPDOWN FOR DEPENDENCY PICKER
   Returns lightweight task list for dropdowns
===================================================== */
exports.getTaskDropdown = async (
  projectId,
  currentTaskId,
  user,
  token,
  search = "",
  context = "PIS"
) => {

  try {

    console.log(
      "========== TASK DROPDOWN START =========="
    );

    console.log(
      "projectId:",
      projectId
    );

    console.log(
      "currentTaskId:",
      currentTaskId
    );

    console.log(
      "search:",
      search
    );

    console.log(
      "userId:",
      user?.id
    );

    if (!user?.id) {
      throw new Error(
        "User missing"
      );
    }

    const isEventTask = context === "EVENT";

    /* ==========================
       VALIDATE MEMBERSHIP
    ========================== */

    if (!isEventTask) {
      const role =
        await getRoleSafe(
          projectId,
          user.id,
          token
        );

      console.log(
        "resolvedRole:",
        role
      );

      if (!role) {
        throw new Error(
          "User not part of project"
        );
      }
    }

    /* ==========================
       FILTERS
    ========================== */

    const where = {

      ...(isEventTask
        ? {
            [Op.or]: [
              { teamId: projectId },
              { projectId: projectId }
            ]
          }
        : { projectId }),

      // Only parent tasks
      level: 0,

      // Exclude completed/missed
      status: {
        [Op.notIn]: [
          "COMPLETED",
          "MISSED"
        ]
      }
    };

    /* ==========================
       EXCLUDE CURRENT TASK
    ========================== */

    if (currentTaskId) {

      where.id = {
        [Op.ne]: currentTaskId
      };
    }

    /* ==========================
       SEARCH FILTER
    ========================== */

    if (search?.trim()) {

      where.title = {
        [Op.like]:
          `%${search.trim()}%`
      };
    }

    console.log(
      "finalWhereClause:"
    );

    console.dir(
      where,
      { depth: null }
    );

    /* ==========================
       FETCH TASKS
    ========================== */

    const tasks =
      await Task.findAll({

        where,

        attributes: [
          "id",
          "title",
          "status",
          "priority",
          "deadline",
          "level"
        ],

        order: [
          ["title", "ASC"]
        ],

        raw: true,
      });

    console.log(
      "tasksFound:",
      tasks.length
    );

    if (tasks.length) {

      console.log(
        "sampleTasks:"
      );

      console.table(

        tasks.map(t => ({

          id: t.id,

          title: t.title,

          status: t.status,

          priority:
            t.priority,

          level:
            t.level
        }))
      );

    } else {

      console.log(
        "No tasks matched filters."
      );
    }

    console.log(
      "=========== TASK DROPDOWN END ==========="
    );

    return tasks.map(task => ({

      id: task.id,

      title: task.title,

      status: task.status,

      priority:
        task.priority,

      deadline:
        task.deadline,
    }));

  } catch (err) {

    console.error(
      "GET TASK DROPDOWN SERVICE ERROR:",
      err.message
    );

    console.error(err);

    throw err;
  }
};

/* =====================================================
   GET PENDING BLOCKERS
===================================================== */
exports.getPendingBlockers = async (
  projectId,
  user,
  token,
  context = "PIS"
) => {
  const isEventTask = context === "EVENT";

  if (!isEventTask) {
    const role = await getRoleSafe(
      projectId,
      user.id,
      token
    );

    if (role !== "LEADER") {
      throw new Error(
        "Only leaders can access blocker queue"
      );
    }
  }

  /* ==================================
     FETCH BLOCKER REQUESTS
  ================================== */

  const tasks = await Task.findAll({
    where: isEventTask
      ? {
          [Op.or]: [
            { teamId: projectId },
            { projectId: projectId }
          ],
          status: "BLOCKER_PENDING_APPROVAL",
        }
      : {
          projectId,
          status: "BLOCKER_PENDING_APPROVAL",
        },
    order: [
      ["updatedAt", "DESC"]
    ],
    raw: true,
  });

  /* ==================================
     FETCH DEPENDENCY TASKS
  ================================== */

  const dependencyIds = [
    ...new Set(
      tasks
        .map(
          t =>
            t.blockedByTaskId
        )
        .filter(Boolean)
    )
  ];

  const dependencyTasks =
    dependencyIds.length
      ? await Task.findAll({
          where: {
            id: dependencyIds,
          },
          attributes: [
            "id",
            "title",
            "status",
            "priority",
            "deadline",
            "progress",
          ],
          raw: true,
        })
      : [];

  const dependencyMap = {};

  dependencyTasks.forEach(
    task => {

      dependencyMap[
        task.id
      ] = task;
    }
  );

  /* ==================================
     BUILD RESPONSE
  ================================== */

  return tasks.map(task => {

    const dependencyTask =
      task.blockedByTaskId
        ? dependencyMap[
            task.blockedByTaskId
          ]
        : null;

    return {

      id: task.id,

      title: task.title,

      status: task.status,

      priority:
        task.priority,

      deadline:
        task.deadline,

      assigneeIds:
        task.assigneeIds,

      requestedAt:
        task.updatedAt,

      blocker:
        buildBlockerDetails(
          task,
          dependencyTask
        ),
    };
  });
};


/* =====================================================
   GET ACTIVE BLOCKED TASKS
===================================================== */
exports.getActiveBlockedTasks = async (
  projectId,
  user,
  token,
  context = "PIS"
) => {
  const isEventTask = context === "EVENT";

  if (!isEventTask) {
    const role = await getRoleSafe(
      projectId,
      user.id,
      token
    );

    if (role !== "LEADER") {
      throw new Error(
        "Only leaders can access blocked tasks"
      );
    }
  }

  const tasks = await Task.findAll({
    where: isEventTask
      ? {
          [Op.or]: [
            { teamId: projectId },
            { projectId: projectId }
          ],
          status: "BLOCKED",
        }
      : {
          projectId,
          status: "BLOCKED",
        },
    order: [["updatedAt", "DESC"]],
    raw: true,
  });

  return tasks.map(task => ({
    id: task.id,

    title: task.title,

    blockerType: task.blockerType,

    blockReason: task.blockReason,

    // ✅ DEPENDENCY BLOCKER
    blockedByTaskId: task.blockedByTaskId,

    // ✅ REQUIREMENTS BLOCKER
    missingRequirements: task.missingRequirements || [],

    // ✅ EXTERNAL BLOCKER
    externalDependencyName:
      task.externalDependencyName,

    externalDependencyEta:
      task.externalDependencyEta,

    blockedSince: task.updatedAt,

    priority: task.priority,

    deadline: task.deadline,
  }));
};

/* =====================================================
   GET BLOCKER SUMMARY
===================================================== */
exports.getBlockerSummary = async (
  projectId,
  user,
  token,
  context = "PIS"
) => {
  const isEventTask = context === "EVENT";

  if (!isEventTask) {
    const role = await getRoleSafe(
      projectId,
      user.id,
      token
    );

    if (role !== "LEADER") {
      throw new Error(
        "Only leaders can access blocker summary"
      );
    }
  }

  const baseWhere = isEventTask
    ? {
        [Op.or]: [
          { teamId: projectId },
          { projectId: projectId }
        ]
      }
    : { projectId };

  const [
    pending,
    blocked,
    dependency,
    requirements,
    external
  ] = await Promise.all([

    Task.count({
      where: {
        ...baseWhere,
        status: "BLOCKER_PENDING_APPROVAL",
      },
    }),

    Task.count({
      where: {
        ...baseWhere,
        status: "BLOCKED",
      },
    }),

    Task.count({
      where: {
        ...baseWhere,
        status: "BLOCKED",
        blockerType: "DEPENDENCY_TASK",
      },
    }),

    Task.count({
      where: {
        ...baseWhere,
        status: "BLOCKED",
        blockerType:
          "REQUIREMENTS_MISSING",
      },
    }),

    Task.count({
      where: {
        ...baseWhere,
        status: "BLOCKED",
        blockerType:
          "EXTERNAL_DEPENDENCY",
      },
    }),

  ]);

  return {
    pendingApproval: pending,
    activeBlocked: blocked,
    byType: {
      dependency,
      requirements,
      external,
    },
  };
};

const buildBlockerDetails = (
  task,
  dependencyTask = null
) => {

  return {

    blockerType:
      task.blockerType,

    blockReason:
      task.blockReason || null,

    /* ==========================
       DEPENDENCY TASK
    ========================== */

    dependencyTask:
      dependencyTask
        ? {
            id:
              dependencyTask.id,

            title:
              dependencyTask.title,

            status:
              dependencyTask.status,

            priority:
              dependencyTask.priority,

            deadline:
              dependencyTask.deadline,

            progress:
              dependencyTask.progress,
          }
        : null,

    /* ==========================
       REQUIREMENTS
    ========================== */

    missingRequirements:
      task.missingRequirements ||
      [],

    /* ==========================
       EXTERNAL DEPENDENCY
    ========================== */

    externalDependency: {

      name:
        task.externalDependencyName ||
        null,

      eta:
        task.externalDependencyEta ||
        null,
    },

    /* ==========================
       HUMAN READABLE
    ========================== */

    explanation:
      getBlockerExplanation(
        task,
        dependencyTask
      ),
  };
};

const getBlockerExplanation = (
  task,
  dependencyTask
) => {

  switch (task.blockerType) {

    case "DEPENDENCY_TASK":

      if (!dependencyTask) {

        return (
          task.blockReason ||
          "Task is waiting on another task."
        );
      }

      return (
        task.blockReason ||
        `Waiting for "${dependencyTask.title}" to progress before work can continue.`
      );

    case "REQUIREMENTS_MISSING":

      return (
        task.blockReason ||
        "Required information or inputs are missing."
      );

    case "EXTERNAL_DEPENDENCY":

      return (
        task.blockReason ||
        (
          task.externalDependencyName
            ? `Waiting for external dependency "${task.externalDependencyName}".`
            : "Waiting on an external dependency."
        )
      );

    default:

      return (
        task.blockReason ||
        "Task is blocked."
      );
  }
};


