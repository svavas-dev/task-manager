const { Task } = require("../models");
const { saveTaskVersion } = require("../utils/taskversion.utils");
const { getNextStatus } = require("../engine/workflow.engine");
const { applyActionEffects } = require("../engine/actionEffects.engine");
const pisService = require("./external/pis.service");

/* =====================================================
   AUTO OUTCOME → SUBTASK CREATOR
===================================================== */
const convertOutcomeToSubtaskInternal = async (parent, index, userId) => {
  const outcome = parent.expectedOutcome[index];
  if (!outcome) return;

  const exists = await Task.findOne({
    where: {
      parentTaskId: parent.id,
      derivedFromOutcomeIndex: index,
    },
  });

  if (exists) return;

  await Task.create({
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
  });
};

/* =====================================================
   PARENT SYNC FROM SUBTASKS
===================================================== */
const syncParentFromSubtasks = async (parentId) => {
  const parent = await Task.findByPk(parentId);
  if (!parent) return;

  const subtasks = await Task.findAll({ where: { parentTaskId: parentId } });
  if (!subtasks.length) return;

  const statuses = subtasks.map(t => t.status);

  /* -------- PROGRESS -------- */
  parent.progress = Math.round(
    subtasks.reduce((s, t) => s + (t.progress || 0), 0) / subtasks.length
  );

  /* -------- STATUS ROLLUP -------- */
  const allCompleted = statuses.every(s => s === "COMPLETED");
  const anyBlocked = statuses.includes("BLOCKED");
  const anyInProgress = statuses.includes("IN_PROGRESS");
  const anyAssigned = statuses.includes("ASSIGNED");

  // ⭐ REVIEW = every subtask is either completed or submitted
  const allReadyForReview =
    statuses.every(s => ["UNDER_REVIEW", "COMPLETED"].includes(s)) &&
    statuses.includes("UNDER_REVIEW");

  if (allCompleted) {
    parent.status = "COMPLETED";
  } else if (anyBlocked) {
    parent.status = "BLOCKED";
  } else if (allReadyForReview) {
    parent.status = "UNDER_REVIEW";
  } else if (anyInProgress) {
    parent.status = "IN_PROGRESS";
  } else if (anyAssigned) {
    parent.status = "ASSIGNED";
  } else {
    parent.status = "ACCEPTED";
  }

  /* -------- RISK -------- */
  parent.isAtRisk = subtasks.some(t => t.isAtRisk);

  await parent.save();
};


/* =====================================================
   ROLE FETCH WRAPPER
===================================================== */
const getRoleSafe = async (projectId, userId, token) => {
  try {
    return await pisService.getUserRoleInProject(projectId, userId, token);
  } catch {
    throw new Error("Authorization service unavailable");
  }
};

/* =====================================================
   PERFORM TASK ACTION (MAIN ENGINE)
===================================================== */
exports.performTaskAction = async (taskId, action, user, token, payload = {}) => {
  console.log("\n=========== TASK ACTION START ===========");
  console.log("Task:", taskId, "Action:", action, "User:", user.id);

  try {
    /* =====================================================
       1️⃣ LOAD TASK
    ===================================================== */
    const task = await Task.findByPk(taskId);
    if (!task) throw new Error("Task not found");

    /* =====================================================
       🔒 PARENT REVIEW STATE LOCK
       Parents cannot manually enter review states
    ===================================================== */
    const derivedOnlyActions = ["SUBMIT_WORK", "APPROVE_WORK", "REJECT_WORK"];
    if (task.level === 0 && derivedOnlyActions.includes(action)) {
      throw new Error("Parent task status is controlled automatically by its subtasks");
    }

    /* =====================================================
       2️⃣ AUTHORIZATION
    ===================================================== */
    const role = await getRoleSafe(task.projectId, user.id, token);
    if (!role) throw new Error("User not part of project");

    const isAssignee = task.assigneeIds?.includes(user.id);
    if (role === "TEAM_MEMBER" && !isAssignee)
      throw new Error("You are not assigned to this task");

    /* =====================================================
       3️⃣ PRE-VALIDATION (DEPENDENCY LOGIC)
    ===================================================== */
    const currentStatus = task.status;

    // 🚨 SUBTASK SUBMISSION BARRIER
    if (action === "SUBMIT_WORK" && task.level === 1 && task.parentTaskId) {
      const siblings = await Task.findAll({
        where: { parentTaskId: task.parentTaskId }
      });

      const notReady = siblings.filter(t =>
        t.id !== task.id &&
        !["UNDER_REVIEW", "COMPLETED"].includes(t.status)
      );

      if (notReady.length) {
        throw new Error("All subtasks must be submitted before review");
      }
    }

    /* =====================================================
       4️⃣ DETERMINE NEXT STATE
    ===================================================== */
    const nextStatus = getNextStatus(currentStatus, action, role);

    /* =====================================================
       5️⃣ SAVE VERSION SNAPSHOT
    ===================================================== */
    await saveTaskVersion(
      task,
      user.id,
      `${action}: ${currentStatus} → ${nextStatus}`
    );

    /* =====================================================
       6️⃣ APPLY SIDE EFFECTS
    ===================================================== */
    await applyActionEffects(task, action, payload, user);

    /* =====================================================
       7️⃣ UPDATE TASK STATUS
    ===================================================== */
    task.status = nextStatus;
    task.lastUpdatedBy = user.id;
    task.lastAction = action;
    await task.save();

    /* =====================================================
       8️⃣ AUTO CREATE SUBTASKS FROM OUTCOME
    ===================================================== */
    if (action === "ACCEPT_TASK" && task.level === 0) {
      let outcomes = Array.isArray(task.expectedOutcome)
        ? task.expectedOutcome.flat(Infinity).filter(Boolean)
        : [];

      for (let i = 0; i < outcomes.length; i++) {
        const title = String(outcomes[i]).trim();
        if (!title) continue;

        const exists = await Task.findOne({
          where: { parentTaskId: task.id, derivedFromOutcomeIndex: i }
        });
        if (exists) continue;

        await Task.create({
          projectId: task.projectId,
          csfId: task.csfId || null,
          creatorId: user.id,
          assigneeIds: [user.id],
          title,
          description: `Derived from parent task: ${task.title}`,
          priority: task.priority || "MEDIUM",
          parentTaskId: task.id,
          level: 1,
          derivedFromOutcomeIndex: i,
          deadline: task.deadline || null,
          status: "ASSIGNED",
          expectedOutcome: [],
          progress: 0,
          isAtRisk: false
        });
      }
    }

    /* =====================================================
       9️⃣ SYNC PARENT STATUS FROM SUBTASKS
    ===================================================== */
    if (task.parentTaskId) {
      await syncParentFromSubtasks(task.parentTaskId);
    }

    console.log("=========== TASK ACTION END ===========\n");
    return task;

  } catch (err) {
    console.error("💥 TASK ACTION CRASHED:", err.message);
    throw err;
  }
};
