const { Task, TaskVersion } = require("../models");
const { saveTaskVersion } = require("../utils/taskversion.utils");
const { getNextStatus, PERMISSIONS } = require("../engine/workflow.engine");
const { applyActionEffects } = require("../engine/actionEffects.engine");
const sequelize = require("../config/db")
const pisService = require("./external/pis.service");

/* =====================================================
   AUTO OUTCOME → SUBTASK CREATOR
===================================================== */
const convertOutcomeToSubtaskInternal = async (parent, index, userId, transaction = null) => {

  if (!parent.expectedOutcome || !Array.isArray(parent.expectedOutcome)) {
    return;
  }

 let outcome = parent.expectedOutcome[index];

if (Array.isArray(outcome)) {
  console.log("⚠️ [convert] outcome is array, flattening:", outcome);
  outcome = outcome[0]; // or outcome.join(", ")
}

// 🔒 final safety
if (typeof outcome !== "string") {
  console.log(" [convert] invalid outcome type:", outcome);
  return;
}

  if (!outcome) {
    console.log("[convert] No outcome at index:", index);
    return;
  }

  const exists = await Task.findOne({
    where: {
      parentTaskId: parent.id,
      derivedFromOutcomeIndex: index,
    },
    transaction,
  });

  if (exists) {
    console.log("[convert] Subtask already exists for index:", index);
    return;
  }

  const parentStatus = String(parent.status || "ASSIGNED").toUpperCase();
  let subtaskStatus = "ASSIGNED";

  if (parentStatus === "ACCEPTED") subtaskStatus = "ACCEPTED";
  else if (parentStatus === "IN_PROGRESS") subtaskStatus = "IN_PROGRESS";
  else if (["SUBMITTED", "UNDER_REVIEW"].includes(parentStatus)) subtaskStatus = "SUBMITTED";
  else if (
    ["BLOCKED", "BLOCKER_PENDING_APPROVAL", "NEGOTIATION", "FAILED", "MISSED", "COMPLETED", "REJECTED"]
      .includes(parentStatus)
  ) {
    subtaskStatus = "ASSIGNED";
  }

  console.log("[convert] Creating subtask:", {
    parentId: parent.id,
    index,
    status: subtaskStatus,
  });

  await Task.create({
    projectId: parent.projectId,
    context: parent.context || "PIS",
    eventId: parent.eventId || null,
    teamId: parent.teamId || null,
    csfId: parent.csfId,
    creatorId: userId,
    assigneeIds: parent.assigneeIds,

    title: outcome,
    description: `Derived from outcome of parent task: ${parent.title}`,
    priority: parent.priority,
    parentTaskId: parent.id,
    level: 1,
    derivedFromOutcomeIndex: index,
    deadline: parent.deadline,
    status: subtaskStatus, // ✅ FIXED
  }, { transaction });

 
};
const syncChildrenFromParent = async (parentId) => {
  const parent = await Task.findByPk(parentId);
  if (!parent) return;

  if (!parent.expectedOutcome || !parent.expectedOutcome.length) return;

  for (let i = 0; i < parent.expectedOutcome.length; i++) {
    await convertOutcomeToSubtaskInternal(parent, i, parent.creatorId);
  }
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

  const state = String(parent.status).toUpperCase();

  for (const child of subtasks) {

    const childState = String(child.status).toUpperCase();

    /* ==========================================
       1. PAUSE STATES (BLOCK / NEGOTIATION)
    ========================================== */
    if (["BLOCKED", "NEGOTIATION", "BLOCKER_PENDING_APPROVAL"].includes(state)) {

      // 🔒 Only store previous state ONCE
      if (!child.previousStatus) {
        child.previousStatus = child.status;
      }

      child.status = state;
    }

    /* ==========================================
       2. RESUME FROM PAUSE
    ========================================== */
    else if (
      ["ASSIGNED","ACCEPTED","IN_PROGRESS"].includes(state) &&
      ["BLOCKED","NEGOTIATION","BLOCKER_PENDING_APPROVAL"].includes(childState)
    ) {

      child.status = child.previousStatus || "ASSIGNED";
      child.previousStatus = null;
    }

    /* ==========================================
       3. COMPLETION CASCADE (SAFE)
    ========================================== */
    else if (state === "COMPLETED") {

      // 🔒 Only update if not already completed
      if (childState !== "COMPLETED") {
        child.status = "COMPLETED";
      }
    }

    /* ==========================================
       4. DO NOTHING FOR REVIEW STATES
    ========================================== */
    else if (["SUBMITTED", "UNDER_REVIEW"].includes(state)) {
      // 🔒 DO NOT TOUCH CHILDREN
      // Children already submitted work
    }

    await child.save({ transaction });
  }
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

  const task = await Task.findByPk(taskId);
  if (!task) throw new Error("Task not found");

  /* ==========================================
     HIERARCHY GUARDS
  ========================================== */
  if (task.level === 0 && action === "SUBMIT_WORK") {
    throw new Error("Parent tasks cannot submit work directly");
  }

  if (task.level === 1 && action === "MARK_AS_DONE") {
    throw new Error("Only parent tasks can be marked as done");
  }

  /* ==========================================
     AUTH
  ========================================== */
  let role;
  const isEventTask = task.context === "EVENT";

  const isAssignee =
    task.assigneeIds?.map(String).includes(String(user.id));

  if (user?.id === "SYSTEM" || user?.role === "SYSTEM") {
    role = "SYSTEM";
  } else if (isEventTask) {
    if (PERMISSIONS.MEMBER?.includes(action) && isAssignee) {
      role = "MEMBER";
    } else {
      role = "LEADER";
    }
  } else {
    role = await getRoleSafe(task.projectId, user.id, token);
    if (!role) throw new Error("User not part of project");
    if (role === "LEADER" && PERMISSIONS.MEMBER?.includes(action) && isAssignee) {
      role = "MEMBER";
    }
  }

  if (role !== "LEADER" && role !== "SYSTEM" && !isAssignee) {
    throw new Error("You are not assigned to this task");
  }

  /* ==========================================
     MARK AS DONE VALIDATION
  ========================================== */
  if (action === "MARK_AS_DONE") {
    const subtasks = await Task.findAll({
      where: { parentTaskId: task.id },
    });

    if (!subtasks.length) {
      throw new Error("Parent task has no subtasks");
    }

    const incomplete = subtasks.filter((st) => {
      const s = normalizeStatus(st.status);
      return !["SUBMITTED", "COMPLETED"].includes(s);
    });

    if (incomplete.length) {
      throw new Error("All subtasks must be submitted before marking parent as done");
    }
  }

  /* ==========================================
     DETERMINE NEXT STATUS
  ========================================== */
  const currentStatus = task.status;
  console.log("TRANSITION DEBUG:", {
  currentStatus: task.status,
  action,
  role,
});
 let nextStatus = getNextStatus(
  currentStatus,
  action,
  role,
  task
);
if (action === "REJECT_WORK") {

  const {
    subtaskId,
    subtaskIds,
    reworkReason,
  } = payload || {};

  const hasSubtask =
    !!subtaskId ||
    (Array.isArray(subtaskIds) &&
      subtaskIds.length > 0);

  if (!hasSubtask) {
    throw new Error(
      "At least one subtask is required"
    );
  }

  if (!reworkReason?.trim()) {
    throw new Error(
      "Rework reason is required"
    );
  }
}
  /* ==========================================
     RESOLVE PREVIOUS STATE
  ========================================== */
  // if (
  //   action === "RESOLVE_BLOCKER" ||
  //   action === "RESOLVE_NEGOTIATION" ||
  //   nextStatus === "__PREVIOUS__"
  // ) {
  //   nextStatus = task.previousStatus || "ASSIGNED";
  // }

  /* ==========================================
     TRANSACTION
  ========================================== */

  const updatedTask = await sequelize.transaction(async (t) => {

    const dbTask = await Task.findByPk(taskId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!dbTask) throw new Error("Task disappeared");

    const previousState = dbTask.toJSON();

    const current = normalizeStatus(dbTask.status);
    const next = normalizeStatus(nextStatus);

    /* =======================================
       IDEMPOTENCY
    ======================================= */
    if (current === next) {
      return dbTask;
    }

    /* =======================================
       🔒 TERMINAL STATE GUARD
    ======================================= */
    if (["COMPLETED", "FAILED", "MISSED"].includes(current)) {
      throw new Error(`Cannot transition from terminal state ${current}`);
    }

    /* =======================================
       🔒 STORE PREVIOUS STATE (CRITICAL FIX)
    ======================================= */
    if (
      ["BLOCKED", "NEGOTIATION", "BLOCKER_PENDING_APPROVAL"].includes(next)
    ) {
      if (!dbTask.previousStatus) {
        dbTask.previousStatus = dbTask.status;
      }
    }

    /* =======================================
       SIDE EFFECTS
    ======================================= */
    await applyActionEffects(
      dbTask,
      action,
      payload,
      user,
      req,
      t
    );

    /* =======================================
       STATUS UPDATE
    ======================================= */
    dbTask.status = next;

    /* =======================================
       CLEAR PREVIOUS ON RESUME
    ======================================= */
    if (
      ["RESOLVE_BLOCKER", "RESOLVE_NEGOTIATION"].includes(action)
    ) {
      dbTask.previousStatus = null;
    }

    dbTask.lastUpdatedBy = user.id;
    dbTask.lastAction = action;

    await dbTask.save({ transaction: t });

    /* =======================================
       VERSION
    ======================================= */
    await saveTaskVersion(
      dbTask,
      user.id,
      `${action}: ${current} → ${next}`,
      t
    );

    /* =======================================
       LOG
    ======================================= */
    await logTaskActivity({
      entity: dbTask,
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

/* ==========================================
   POST COMMIT
========================================== */

try {

  /* ==========================================
     1️⃣ CREATE SUBTASKS (ONLY ON ACCEPT)
  ========================================== */
  if (action === "ACCEPT_TASK" && updatedTask.level === 0) {
    console.log("Creating subtasks for parent:", updatedTask.id);

    const parent = await Task.findByPk(updatedTask.id);

    if (!parent) {
      console.log(" Parent not found after update");
      return updatedTask;
    }

    if (!Array.isArray(parent.expectedOutcome) || parent.expectedOutcome.length === 0) {
      console.log(" No expectedOutcome → skipping subtask creation");
    } else {
      for (let i = 0; i < parent.expectedOutcome.length; i++) {
        console.log(`Creating subtask index: ${i}`);

        await convertOutcomeToSubtaskInternal(
          parent,
          i,
          parent.creatorId
        );
      }

      console.log("Subtasks created successfully");
    }
  }

  /* ==========================================
     2️⃣ DOWNWARD PROPAGATION (CRITICAL)
  ========================================== */
  if (updatedTask.level === 0) {
    const subtasks = await Task.findAll({
      where: { parentTaskId: updatedTask.id },
    });


    for (const subtask of subtasks) {

      // ACCEPT → ASSIGNED → ACCEPTED
      if (
        action === "ACCEPT_TASK" &&
        subtask.status === "ASSIGNED"
      ) {
        subtask.status = "ACCEPTED";
      }

      // START WORK → move children to IN_PROGRESS
      if (
        ["START_WORK", "START"].includes(action) &&
        ["ASSIGNED", "ACCEPTED"].includes(subtask.status)
      ) {
        subtask.status = "IN_PROGRESS";
      }

      await subtask.save();
    }
  }

  /* ==========================================
     3️⃣ SYNC PARENT FROM SUBTASKS
  ========================================== */
  if (updatedTask.parentTaskId) {
    console.log("🔄 Syncing parent from subtasks:", updatedTask.parentTaskId);
    await syncParentFromSubtasks(updatedTask.parentTaskId);
  }
/* ==========================================
   COMPLETE CHILDREN WHEN PARENT COMPLETES
========================================== */
if (
  updatedTask.level === 0 &&
  normalizeStatus(updatedTask.status) === "COMPLETED"
) {

  await Task.update(
    {
      status: "COMPLETED",
    },
    {
      where: {
        parentTaskId: updatedTask.id,
      },
    }
  );

  console.log(
    "✅ All subtasks completed for parent:",
    updatedTask.id
  );
}

/* ==========================================
   DEPENDENCY RESOLUTION
========================================== */
if (normalizeStatus(updatedTask.status) === "COMPLETED") {

  console.log(
    "🔗 Resolving dependencies for:",
    updatedTask.id
  );

  const {
    autoResolveDependentTasks,
  } = require("./block.automation.service");

  await autoResolveDependentTasks(
    updatedTask.id
  );
}
  /* ==========================================
     4️⃣ DEPENDENCY RESOLUTION
  ========================================== */
if (normalizeStatus(updatedTask.status) === "COMPLETED") {

  console.log(
    "🔗 Resolving dependencies for:",
    updatedTask.id
  );

  const {
    autoResolveDependentTasks,
  } = require("./block.automation.service");

  await autoResolveDependentTasks(
    updatedTask.id
  );
}

} catch (err) {
  console.error("POST-COMMIT ERROR:", err);
}}
const TERMINAL_STATUSES = [
  "COMPLETED",

  "MISSED"
];

const FIELD_RULES = {
  title: ["ASSIGNED", "ACCEPTED", "IN_PROGRESS", "NEGOTIATION"],
  description: ["ASSIGNED", "ACCEPTED", "IN_PROGRESS", "NEGOTIATION"],
  deadline: ["ASSIGNED", "ACCEPTED", "IN_PROGRESS", "NEGOTIATION", "REJECTED"],
  startDate: ["ASSIGNED", "NEGOTIATION", "REJECTED" ],

assigneeIds: ["ASSIGNED", "ACCEPTED", "REJECTED"],

  csfId: ["ASSIGNED", "ACCEPTED"],
  expectedOutcome: ["ASSIGNED", "ACCEPTED", "IN_PROGRESS", "NEGOTIATION"],
  // acceptanceSLA: ["ASSIGNED"]
};

exports.editTask = async (taskId, updates, user, token) => {
  return await sequelize.transaction(async (t) => {

    const task = await Task.findByPk(taskId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!task) {
      throw new Error("Task not found");
    }

    /* ==========================================
       ROLE VALIDATION
    ========================================== */
    const isEventTask = task.context === "EVENT";
    if (!isEventTask) {
      const roleData = await pisService.getUserRoleInProject(
        task.projectId,
        token
      );

      const role = String(
        roleData?.projectRole || roleData
      ).toUpperCase();

      if (role !== "LEADER") {
        throw new Error("Only team leaders can edit tasks");
      }
    }

    /* ==========================================
       STATUS VALIDATION
    ========================================== */
    if (TERMINAL_STATUSES.includes(task.status)) {
      throw new Error(
        `Cannot edit task in ${task.status} state`
      );
    }

    const previousState = task.toJSON();

    const oldStatus = task.status;
    const oldProgress = task.progress;
    const oldRisk = task.isAtRisk;

    const changedFields = {};

    /* ==========================================
       APPLY FIELD CHANGES
    ========================================== */
    for (const field of Object.keys(updates)) {

      if (!FIELD_RULES[field]) {
        throw new Error(`${field} is not editable`);
      }

      if (!FIELD_RULES[field].includes(task.status)) {
        throw new Error(
          `${field} cannot be edited in ${task.status} state`
        );
      }

      if (
        field === "expectedOutcome" &&
        task.level !== 0
      ) {
        throw new Error(
          "Only parent tasks can modify expected outcomes"
        );
      }

      const oldValue = task[field];
      const newValue = updates[field];

      if (
        JSON.stringify(oldValue) !==
        JSON.stringify(newValue)
      ) {
        task[field] = newValue;

        changedFields[field] = {
          from: oldValue,
          to: newValue,
        };
      }
    }

    if (
      Object.keys(changedFields).length === 0
    ) {
      throw new Error("No valid changes detected");
    }

    task.lastUpdatedBy = user.id;
    task.lastAction = "TASK_EDITED";

    /* ==========================================
       AUTO RESOLVE PAUSED STATES
    ========================================== */

    // If editing while in negotiation,
    // assume leader accepted changes.
    if (task.status === "NEGOTIATION") {

      task.status =
        task.previousStatus || "ASSIGNED";

      task.previousStatus = null;
      task.pauseReasonType = null;
      task.pauseReasonCode = null;
      task.pausedAt = null;
      task.resumedAt = new Date();

      task.negotiationRequested = false;
    }

    // If editing while blocked,
    // assume blocker handled.
    else if (task.status === "BLOCKED") {

      task.status =
        task.previousStatus || "ASSIGNED";

      task.previousStatus = null;
      task.pauseReasonType = null;
      task.pauseReasonCode = null;
      task.pausedAt = null;
      task.resumedAt = new Date();

      task.blockReason = null;
      task.isAtRisk = false;
    }

    else if (task.status === "REJECTED") {

  task.status = "ASSIGNED"; // or "ACCEPTED"

  task.previousStatus = null;
  task.pauseReasonType = null;
  task.pauseReasonCode = null;
  task.resumedAt = new Date();
}
    /* ==========================================
       SAVE TASK
    ========================================== */
    await task.save({ transaction: t });

    /* ==========================================
       SAVE VERSION SNAPSHOT
    ========================================== */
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

    /* ==========================================
       AUDIT LOG
    ========================================== */
    await logTaskActivity({
      entity: task,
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
