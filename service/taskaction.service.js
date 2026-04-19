const { Task, TaskVersion } = require("../models");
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
  if (!projectId || !userId) {
    throw new Error("ProjectId or UserId missing");
  }

  try {
    const roleData = await pisService.getUserRoleInProject(projectId, token);

    console.log("🔎 ROLE DATA FROM PIS:", roleData);

    const projectRole = roleData?.projectRole;

    if (!projectRole) {
      throw new Error("User not part of project");
    }

    return String(projectRole).toUpperCase(); // 🔥 returns "LEADER"
  } catch (err) {
    console.error("PIS ROLE CHECK FAILED:", err.message);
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
  /* ======================================================
     1️⃣ READ + VALIDATION (NO TRANSACTION)
     ====================================================== */

  const task = await Task.findByPk(taskId);
  if (!task) throw new Error("Task not found");

  // Hierarchy guards
  if (task.level === 0 && action === "SUBMIT_WORK")
    throw new Error("Parent tasks cannot submit work directly");

  if (task.level === 1 && action === "MARK_AS_DONE")
    throw new Error("Only parent tasks can be marked as done");

  // Authorization
const role = await getRoleSafe(task.projectId, user.id, token);
  if (!role) throw new Error("User not part of project");

const isAssignee = task.assigneeIds?.includes(user.id);

if (role !== "LEADER" && !isAssignee) {
  throw new Error("You are not assigned to this task");
}
  // MARK_AS_DONE validation
  if (action === "MARK_AS_DONE") {
    const subtasks = await Task.findAll({
      where: { parentTaskId: task.id },
    });

    if (!subtasks.length)
      throw new Error("Parent task has no subtasks");

    const incomplete = subtasks.filter(
      (st) => normalizeStatus(st.status) !== "SUBMITTED"
    );

    if (incomplete.length)
      throw new Error(
        "All subtasks must be submitted before marking parent as done"
      );
  }

  const currentStatus = task.status;
  const nextStatus = getNextStatus(currentStatus, action, role);

  /* ======================================================
     2️⃣ ATOMIC WRITE TRANSACTION (SHORT + SAFE)
     ====================================================== */

  const updatedTask = await sequelize.transaction(async (t) => {

    // Re-fetch inside transaction (no hard lock)
    const dbTask = await Task.findByPk(taskId, {
      transaction: t,
    });

    if (!dbTask) throw new Error("Task disappeared");

    // 🛑 Idempotency guard (prevents duplicate approval)
    if (normalizeStatus(dbTask.status) === normalizeStatus(nextStatus)) {
      return dbTask;
    }

    const previousState = dbTask.toJSON();

    // Apply business effects
    await applyActionEffects(
      dbTask,
      action,
      payload,
      user,
      req,
      t
    );

    // Core status update
    dbTask.status = nextStatus;
    dbTask.lastUpdatedBy = user.id;
    dbTask.lastAction = action;

    await dbTask.save({ transaction: t });

    // Save version snapshot
await saveTaskVersion(
  dbTask,
  user.id,
  `${action}: ${currentStatus} → ${nextStatus}`,
  t
);


    // Audit log
 await logTaskActivity({
  entity: dbTask,   // ✅ CORRECT KEY
  actionType: action,
  user,
  previousState,
  metadata: {
    entityType: dbTask.level === 0 ? "TASK" : "SUBTASK",
  },
  transaction: t,
});
    return dbTask;
  });

  /* ======================================================
     3️⃣ POST-COMMIT OPERATIONS (OUTSIDE TX)
     ====================================================== */

  try {
    // Downward propagation
    if (updatedTask.level === 0) {
      const subtasks = await Task.findAll({
        where: { parentTaskId: updatedTask.id },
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

    // Auto subtask creation
    if (action === "ACCEPT_TASK" && updatedTask.level === 0) {
      const outcomes = Array.isArray(updatedTask.expectedOutcome)
        ? updatedTask.expectedOutcome.flat(Infinity).filter(Boolean)
        : [];

      for (let i = 0; i < outcomes.length; i++) {
        const title = String(outcomes[i]).trim();
        if (!title) continue;

        const exists = await Task.findOne({
          where: {
            parentTaskId: updatedTask.id,
            derivedFromOutcomeIndex: i,
          },
        });

        if (exists) continue;

        await Task.create({
          projectId: updatedTask.projectId,
          csfId: updatedTask.csfId || null,
          creatorId: user.id,
          assigneeIds: [user.id],
          title,
          description: `Derived from parent task: ${updatedTask.title}`,
          priority: updatedTask.priority || "MEDIUM",
          parentTaskId: updatedTask.id,
          level: 1,
          derivedFromOutcomeIndex: i,
          deadline: updatedTask.deadline || null,
          status: "ASSIGNED",
          expectedOutcome: [],
          progress: 0,
          isAtRisk: false,
        });
      }
    }

    // Upward sync
    if (updatedTask.parentTaskId) {
      await syncParentFromSubtasks(updatedTask.parentTaskId);
    }

  } catch (postCommitError) {
    console.error("Post-commit operation failed:", postCommitError);
    // Do NOT throw — task update already committed
  }

  return updatedTask;
};



const TERMINAL_STATUSES = [
  "COMPLETED",
  "FAILED",
  "MISSED"
];

const FIELD_RULES = {
  title: ["ASSIGNED", "ACCEPTED", "IN_PROGRESS", "NEGOTIATION"],
  description: ["ASSIGNED", "ACCEPTED", "IN_PROGRESS", "NEGOTIATION"],
  deadline: ["ASSIGNED", "ACCEPTED", "IN_PROGRESS", "NEGOTIATION"],
  startDate: ["ASSIGNED", ],

assigneeIds: ["ASSIGNED", "ACCEPTED", "BLOCKED"],

  csfId: ["ASSIGNED"],
  expectedOutcome: ["ASSIGNED", "ACCEPTED", "IN_PROGRESS", "NEGOTIATION"],
  acceptanceSLA: ["ASSIGNED"]
};

exports.editTask = async (taskId, updates, user, token) => {
  return await sequelize.transaction(async (t) => {

    const task = await Task.findByPk(taskId, {
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (!task) throw new Error("Task not found");

    const role = await pisService.getUserRoleInProject(
      task.projectId,
 
      token
    );

    if (role !== "LEADER")
      throw new Error("Only team leaders can edit tasks");

    if (TERMINAL_STATUSES.includes(task.status))
      throw new Error(`Cannot edit task in ${task.status} state`);

    const previousState = task.toJSON();
    const oldStatus = task.status;   // ✅ Track old status
    const oldProgress = task.progress;
    const oldRisk = task.isAtRisk;

    const changedFields = {};

    for (const field of Object.keys(updates)) {

      if (!FIELD_RULES[field])
        throw new Error(`${field} is not editable`);

      if (!FIELD_RULES[field].includes(task.status))
        throw new Error(`${field} cannot be edited in ${task.status} state`);

      if (field === "expectedOutcome" && task.level !== 0)
        throw new Error("Only parent tasks can modify expected outcomes");

      const oldValue = task[field];
      const newValue = updates[field];

      if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
        task[field] = newValue;
        changedFields[field] = {
          from: oldValue,
          to: newValue
        };
      }
    }

    if (Object.keys(changedFields).length === 0)
      throw new Error("No valid changes detected");

    task.lastUpdatedBy = user.id;
    task.lastAction = "TASK_EDITED";

    // 🔁 Auto resolve negotiation
    if (task.status === "NEGOTIATION") {
      task.status = getNextStatus(
        "NEGOTIATION",
        "RESOLVE_NEGOTIATION",
        "LEADER"
      );
    }

    // 🔁 If task was blocked, re-assign it
    else if (task.status === "BLOCKED") {
      task.status = "ASSIGNED";
    }

    await task.save({ transaction: t });

    // ✅ SAVE VERSION ONLY IF IMPORTANT STATE CHANGED
    if (
      oldStatus !== task.status ||
      oldProgress !== task.progress ||
      oldRisk !== task.isAtRisk
    ) {
      await saveTaskVersion(
        task,
        user.id,
        `EDIT: ${oldStatus} → ${task.status}`,
        t
      );
    }

    await logTaskActivity({
      task,
      actionType: "TASK_EDITED",
      user,
      previousState,
      metadata: { changedFields },
      transaction: t
    });

    return task;
  });
};
