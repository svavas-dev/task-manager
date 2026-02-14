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

  /* -------- STATUS ROLLUP (NO REVIEW CONTROL) -------- */
  const allCompleted = statuses.every(s => s === "COMPLETED");
  const anyBlocked = statuses.includes("BLOCKED");
  const anyInProgress = statuses.includes("IN_PROGRESS");
  const anyAssigned = statuses.includes("ASSIGNED");

  if (allCompleted) {
    parent.status = "COMPLETED";
  } else if (anyBlocked) {
    parent.status = "BLOCKED";
  } else if (anyInProgress) {
    parent.status = "IN_PROGRESS";
  } else if (anyAssigned) {
    parent.status = "ASSIGNED";
  }
  // 🚫 Do NOT touch READY_FOR_REVIEW or UNDER_REVIEW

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

const normalizeStatus = (status) => {
  return String(status).toUpperCase();
};

exports.performTaskAction = async (taskId, action, user, token, payload = {}, req) => {
  console.log("\n=========== TASK ACTION START ===========");
  console.log("Task:", taskId, "Action:", action, "User:", user.id);

  try {
    const task = await Task.findByPk(taskId);
    if (!task) throw new Error("Task not found");

    /* ===============================
       BASIC HIERARCHY GUARDS
    =============================== */

    if (task.level === 0 && action === "SUBMIT_WORK") {
      throw new Error("Parent tasks cannot submit work directly");
    }

    if (task.level === 1 && action === "MARK_AS_DONE") {
      throw new Error("Only parent tasks can be marked as done");
    }

    /* ===============================
       AUTHORIZATION
    =============================== */

    const role = await getRoleSafe(task.projectId, user.id, token);
    if (!role) throw new Error("User not part of project");

    const isAssignee = task.assigneeIds?.includes(user.id);
    if (role === "TEAM_MEMBER" && !isAssignee)
      throw new Error("You are not assigned to this task");

    /* ===============================
       ✅ CORRECT MARK_AS_DONE VALIDATION
    =============================== */

    if (action === "MARK_AS_DONE") {
      const subtasks = await Task.findAll({
        where: { parentTaskId: task.id }
      });

      if (!subtasks.length)
        throw new Error("Parent task has no subtasks");

      console.log("Subtask statuses:", subtasks.map(s => s.status));

      const incomplete = subtasks.filter(st =>
        normalizeStatus(st.status) !== "SUBMITTED"
      );

      if (incomplete.length) {
        throw new Error(
          "All subtasks must be submitted before marking parent as done"
        );
      }
    }

    /* ===============================
       STATE MACHINE
    =============================== */

    const currentStatus = task.status;
    const nextStatus = getNextStatus(currentStatus, action, role);

    await saveTaskVersion(
      task,
      user.id,
      `${action}: ${currentStatus} → ${nextStatus}`
    );

    await applyActionEffects(task, action, payload, user, req);


    task.status = nextStatus;
    task.lastUpdatedBy = user.id;
    task.lastAction = action;
    await task.save();

    /* ===============================
       DOWNWARD PROPAGATION
    =============================== */

    if (task.level === 0) {
      const subtasks = await Task.findAll({
        where: { parentTaskId: task.id }
      });

      for (const subtask of subtasks) {

        if (action === "ACCEPT_TASK" && subtask.status === "ASSIGNED") {
          subtask.status = "ACCEPTED";
        }

        if (
          action === "START_WORK" &&
          ["ASSIGNED", "ACCEPTED"].includes(subtask.status)
        ) {
          subtask.status = "IN_PROGRESS";
        }

        await subtask.save();
      }
    }

    /* ===============================
       AUTO CREATE SUBTASKS
    =============================== */

    if (action === "ACCEPT_TASK" && task.level === 0) {
      const outcomes = Array.isArray(task.expectedOutcome)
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

    /* ===============================
       UPWARD SYNC
    =============================== */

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
