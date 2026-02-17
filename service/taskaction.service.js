const { Task } = require("../models");
const { saveTaskVersion } = require("../utils/taskversion.utils");
const { getNextStatus } = require("../engine/workflow.engine");
const { applyActionEffects } = require("../engine/actionEffects.engine");
const sequelize = require("../config/db")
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

const syncParentFromSubtasks = async (parentId, transaction) => {

  const parent = await Task.findByPk(parentId, {
    transaction,
  });

  if (!parent) return;

  const subtasks = await Task.findAll({
    where: { parentTaskId: parentId },
    transaction,
  });

  if (!subtasks.length) return;

  const statuses = subtasks.map(t => t.status);

  parent.progress = Math.round(
    subtasks.reduce((s, t) => s + (t.progress || 0), 0) / subtasks.length
  );

  if (statuses.every(s => s === "COMPLETED"))
    parent.status = "COMPLETED";
  else if (statuses.includes("BLOCKED"))
    parent.status = "BLOCKED";
  else if (statuses.includes("IN_PROGRESS"))
    parent.status = "IN_PROGRESS";
  else if (statuses.includes("ASSIGNED"))
    parent.status = "ASSIGNED";

  parent.isAtRisk = subtasks.some(t => t.isAtRisk);

  await parent.save({ transaction });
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



const { logTaskActivity } = require("../utils/activity.logger");

const normalizeStatus = (status) => String(status).toUpperCase();

exports.performTaskAction = async (
  taskId,
  action,
  user,
  token,
  payload = {},
  req
) => {

  return await sequelize.transaction(async (t) => {

    /* ===============================
       🔒 LOCK TASK ROW
    =============================== */
    const task = await Task.findByPk(taskId, {
      transaction: t,
  

    });

    if (!task) throw new Error("Task not found");

    /* ===============================
       HIERARCHY GUARDS
    =============================== */

    if (task.level === 0 && action === "SUBMIT_WORK")
      throw new Error("Parent tasks cannot submit work directly");

    if (task.level === 1 && action === "MARK_AS_DONE")
      throw new Error("Only parent tasks can be marked as done");

    /* ===============================
       AUTHORIZATION
    =============================== */

    const role = await getRoleSafe(task.projectId, user.id, token);
    if (!role) throw new Error("User not part of project");

    const isAssignee = task.assigneeIds?.includes(user.id);
    if (role === "TEAM_MEMBER" && !isAssignee)
      throw new Error("You are not assigned to this task");

    /* ===============================
       MARK_AS_DONE VALIDATION
    =============================== */

    if (action === "MARK_AS_DONE") {
      const subtasks = await Task.findAll({
        where: { parentTaskId: task.id },
        transaction: t,


      });

      if (!subtasks.length)
        throw new Error("Parent task has no subtasks");

      const incomplete = subtasks.filter(st =>
        normalizeStatus(st.status) !== "SUBMITTED"
      );

      if (incomplete.length)
        throw new Error(
          "All subtasks must be submitted before marking parent as done"
        );
    }

    /* ===============================
       STATE MACHINE
    =============================== */

    const currentStatus = task.status;
    const nextStatus = getNextStatus(currentStatus, action, role);

    const previousState = task.toJSON();


/* ===============================
   APPLY BUSINESS EFFECTS
=============================== */
await applyActionEffects(task, action, payload, user, req, t);

/* ===============================
   UPDATE CORE STATUS
=============================== */
task.status = nextStatus;
task.lastUpdatedBy = user.id;
task.lastAction = action;

await task.save({ transaction: t });

/* ===============================
   SAVE VERSION SNAPSHOT (FINAL STATE)
=============================== */
await saveTaskVersion(
  task,
  user.id,
  `${action}: ${currentStatus} → ${nextStatus}`,
  t
);


    /* ===============================
       LOG AUDIT EVENT
    =============================== */
    await logTaskActivity({
      task,
      actionType: action,
      user,
      previousState,
      transaction: t,
    });

    /* ===============================
       DOWNWARD PROPAGATION
    =============================== */
    if (task.level === 0) {

      const subtasks = await Task.findAll({
        where: { parentTaskId: task.id },
        transaction: t,
     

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

        await subtask.save({ transaction: t });
      }
    }

    /* ===============================
       AUTO SUBTASK CREATION
    =============================== */
    if (action === "ACCEPT_TASK" && task.level === 0) {

      const outcomes = Array.isArray(task.expectedOutcome)
        ? task.expectedOutcome.flat(Infinity).filter(Boolean)
        : [];

      for (let i = 0; i < outcomes.length; i++) {

        const title = String(outcomes[i]).trim();
        if (!title) continue;

        const exists = await Task.findOne({
          where: { parentTaskId: task.id, derivedFromOutcomeIndex: i },
          transaction: t,
 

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
          isAtRisk: false,
        }, { transaction: t });
      }
    }

    /* ===============================
       UPWARD SYNC
    =============================== */
    if (task.parentTaskId) {
      await syncParentFromSubtasks(task.parentTaskId, t);
    }

    return task;
  });
};


const EDITABLE_STATUSES = [
  "ASSIGNED",
  "ACCEPTED",
  "IN_PROGRESS",
  "NEGOTIATION",
];

const ALLOWED_FIELDS = [
  "title",
  "description",
  "deadline",
  "priority",
  "expectedOutcome",
];

exports.editTask = async (taskId, updates, user, token) => {

  return await sequelize.transaction(async (t) => {

    /* ===============================
       🔒 LOCK TASK
    =============================== */
const task = await Task.findByPk(taskId, {
  transaction: t,
  lock: t.LOCK.UPDATE,
});


    if (!task) throw new Error("Task not found");

    /* ===============================
       🔐 ROLE VALIDATION
    =============================== */
    const role = await pisService.getUserRoleInProject(
      task.projectId,
      user.id,
      token
    );

    if (role !== "TEAM_LEAD")
      throw new Error("Only team leaders can edit tasks");

    /* ===============================
       🛑 STATUS VALIDATION
    =============================== */
    if (!EDITABLE_STATUSES.includes(task.status))
      throw new Error(
        `Task cannot be edited in ${task.status} state`
      );

    const previousState = task.toJSON();
    const changedFields = {};

    /* ===============================
       🧠 APPLY CONTROLLED UPDATES
    =============================== */
    for (const field of ALLOWED_FIELDS) {

      if (updates[field] === undefined) continue;

      if (field === "expectedOutcome" && task.level !== 0)
        throw new Error("Only parent tasks can modify expected outcomes");

      const oldValue = task[field];
      const newValue = updates[field];

      if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
        task[field] = newValue;
        changedFields[field] = {
          from: oldValue,
          to: newValue,
        };
      }
    }

    if (Object.keys(changedFields).length === 0)
      throw new Error("No valid changes detected");

    task.lastUpdatedBy = user.id;
    task.lastAction = "TASK_EDITED";

    await task.save({ transaction: t });

    /* ===============================
       📝 AUDIT LOG
    =============================== */
    await logTaskActivity({
      task,
      actionType: "TASK_EDITED",
      user,
      previousState,
      metadata: {
        changedFields,
      },
      transaction: t,
    });

    return task;
  });
};