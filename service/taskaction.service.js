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
  const outcome = parent.expectedOutcome?.[index];

  if (!outcome || !String(outcome).trim()) return;

  const exists = await Task.findOne({
    where: {
      parentTaskId: parent.id,
      derivedFromOutcomeIndex: index,
    },
  });

  if (exists) return;

  /* ==========================================
     SUBTASK STATUS RULE
     Parent owns workflow decisions:
     reject / negotiate / blocker happen only
     on parent task, never on subtasks
  ========================================== */

  const parentStatus = String(parent.status || "ASSIGNED").toUpperCase();

  let subtaskStatus = "ASSIGNED";

  if (["IN_PROGRESS", "UNDER_REVIEW", "SUBMITTED"].includes(parentStatus)) {
    subtaskStatus = "IN_PROGRESS";
  } else if (parentStatus === "ACCEPTED") {
    subtaskStatus = "ACCEPTED";
  } else if (
    [
      "BLOCKED",
      "BLOCKER_PENDING_APPROVAL",
      "NEGOTIATION",
      "FAILED",
      "MISSED",
      "COMPLETED",
    ].includes(parentStatus)
  ) {
    // keep child dormant because parent controls these states
    subtaskStatus = "ASSIGNED";
  }

  await Task.create({
    projectId: parent.projectId,
    csfId: parent.csfId,
    creatorId: userId,
    assigneeIds: [userId],
    title: String(outcome).trim(),
    description: `Derived from outcome of parent task: ${parent.title}`,
    priority: parent.priority,
    parentTaskId: parent.id,
    level: 1,
    derivedFromOutcomeIndex: index,
    deadline: parent.deadline,
    status: subtaskStatus,
    expectedOutcome: [],
    progress: 0,
    isAtRisk: false,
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

  const statuses = subtasks.map(t => String(t.status).toUpperCase());

  /* ==========================================
     PROGRESS = AVG OF CHILDREN
  ========================================== */
  parent.progress = Math.round(
    subtasks.reduce(
      (sum, task) => sum + (task.progress || 0),
      0
    ) / subtasks.length
  );

  /* ==========================================
     STATUS PRIORITY LOGIC
  ========================================== */

  // All done
  if (statuses.every(s => s === "COMPLETED")) {
    parent.status = "COMPLETED";
  }

  // Any active execution
  else if (
    statuses.includes("IN_PROGRESS") ||
    statuses.includes("UNDER_REVIEW") ||
    statuses.includes("SUBMITTED")
  ) {
    parent.status = "IN_PROGRESS";
  }

  // Any paused child = parent still active but risky
  else if (
    statuses.includes("BLOCKED") ||
    statuses.includes("NEGOTIATION")
  ) {
    parent.status = "IN_PROGRESS";
  }

  // Accepted but not started
  else if (statuses.includes("ACCEPTED")) {
    parent.status = "ACCEPTED";
  }

  // Default pending
  else {
    parent.status = "ASSIGNED";
  }

  /* ==========================================
     RISK LOGIC
  ========================================== */
  parent.isAtRisk = subtasks.some(task =>
    task.isAtRisk === true ||
    ["BLOCKED", "NEGOTIATION", "MISSED"].includes(
      String(task.status).toUpperCase()
    )
  );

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
     1️⃣ READ + VALIDATION
  ====================================================== */

  const task = await Task.findByPk(taskId);

  if (!task) {
    throw new Error("Task not found");
  }

  /* ------------------------------------------
     HIERARCHY GUARDS
  ------------------------------------------ */
  if (
    task.level === 0 &&
    action === "SUBMIT_WORK"
  ) {
    throw new Error(
      "Parent tasks cannot submit work directly"
    );
  }

  if (
    task.level === 1 &&
    action === "MARK_AS_DONE"
  ) {
    throw new Error(
      "Only parent tasks can be marked as done"
    );
  }

/* ------------------------------------------
   AUTHORIZATION
------------------------------------------ */
let role;

if (
  user?.id === "SYSTEM" ||
  user?.role === "SYSTEM"
) {
  role = "SYSTEM";
} else {
  role = await getRoleSafe(
    task.projectId,
    user.id,
    token
  );

  if (!role) {
    throw new Error(
      "User not part of project"
    );
  }
}

const isAssignee =
  task.assigneeIds
    ?.map(String)
    .includes(String(user.id));

if (
  role !== "LEADER" &&
  role !== "SYSTEM" &&
  !isAssignee
) {
  throw new Error(
    "You are not assigned to this task"
  );
}

  /* ======================================================
     MARK AS DONE VALIDATION
  ====================================================== */
  if (action === "MARK_AS_DONE") {
    const subtasks =
      await Task.findAll({
        where: {
          parentTaskId: task.id,
        },
      });

    if (!subtasks.length) {
      throw new Error(
        "Parent task has no subtasks"
      );
    }

    const incomplete =
      subtasks.filter(
        (st) =>
          normalizeStatus(
            st.status
          ) !== "SUBMITTED"
      );

    if (incomplete.length) {
      throw new Error(
        "All subtasks must be submitted before marking parent as done"
      );
    }
  }

  /* ======================================================
     DETERMINE NEXT STATUS
  ====================================================== */

  const currentStatus = task.status;

  let nextStatus =
    getNextStatus(
      currentStatus,
      action,
      role
    );

  /* ------------------------------------------
     RESUME TO PREVIOUS STATE
  ------------------------------------------ */
  if (
    action === "RESOLVE_BLOCKER" ||
    action ===
      "RESOLVE_NEGOTIATION" ||
    nextStatus ===
      "__PREVIOUS__"
  ) {
    nextStatus =
      task.previousStatus ||
      "ASSIGNED";
  }

  /* ======================================================
     2️⃣ TRANSACTION
  ====================================================== */

  const updatedTask =
    await sequelize.transaction(
      async (t) => {
        const dbTask =
          await Task.findByPk(
            taskId,
            {
              transaction: t,
              lock: t.LOCK.UPDATE,
            }
          );

        if (!dbTask) {
          throw new Error(
            "Task disappeared"
          );
        }

        const previousState =
          dbTask.toJSON();

        /* --------------------------------------
           IDEMPOTENCY GUARD
        -------------------------------------- */
        if (
          normalizeStatus(
            dbTask.status
          ) ===
          normalizeStatus(
            nextStatus
          )
        ) {
          return dbTask;
        }

        /* --------------------------------------
           SIDE EFFECTS
        -------------------------------------- */
        await applyActionEffects(
          dbTask,
          action,
          payload,
          user,
          req,
          t
        );

        /* --------------------------------------
           MAIN STATUS UPDATE
        -------------------------------------- */
        dbTask.status =
          nextStatus;

        dbTask.lastUpdatedBy =
          user.id;

        dbTask.lastAction =
          action;

        await dbTask.save({
          transaction: t,
        });

        /* --------------------------------------
           VERSION SNAPSHOT
        -------------------------------------- */
        await saveTaskVersion(
          dbTask,
          user.id,
          `${action}: ${currentStatus} → ${nextStatus}`,
          t
        );

        /* --------------------------------------
           AUDIT LOG
        -------------------------------------- */
        await logTaskActivity({
          entity: dbTask,
          actionType:
            action,
          user,
          previousState,
          metadata: {
            entityType:
              dbTask.level ===
              0
                ? "TASK"
                : "SUBTASK",
          },
          transaction: t,
        });

        return dbTask;
      }
    );

  /* ======================================================
     3️⃣ POST COMMIT OPERATIONS
  ====================================================== */

  try {
    /* ------------------------------------------
       DOWNWARD PROPAGATION
    ------------------------------------------ */
    if (
      updatedTask.level === 0
    ) {
      const subtasks =
        await Task.findAll({
          where: {
            parentTaskId:
              updatedTask.id,
          },
        });

      for (const subtask of subtasks) {
        if (
          action ===
            "ACCEPT_TASK" &&
          subtask.status ===
            "ASSIGNED"
        ) {
          subtask.status =
            "ACCEPTED";
        }

        if (
          action ===
            "START_WORK" &&
          [
            "ASSIGNED",
            "ACCEPTED",
          ].includes(
            subtask.status
          )
        ) {
          subtask.status =
            "IN_PROGRESS";
        }

        await subtask.save();
      }
    }

    /* ------------------------------------------
       AUTO CREATE SUBTASKS
    ------------------------------------------ */
    if (
      action ===
        "ACCEPT_TASK" &&
      updatedTask.level === 0
    ) {
      const outcomes =
        Array.isArray(
          updatedTask.expectedOutcome
        )
          ? updatedTask.expectedOutcome
              .flat(
                Infinity
              )
              .filter(
                Boolean
              )
          : [];

      for (
        let i = 0;
        i <
        outcomes.length;
        i++
      ) {
        const title =
          String(
            outcomes[i]
          ).trim();

        if (!title)
          continue;

        const exists =
          await Task.findOne(
            {
              where: {
                parentTaskId:
                  updatedTask.id,
                derivedFromOutcomeIndex:
                  i,
              },
            }
          );

        if (exists)
          continue;

        await Task.create({
          projectId:
            updatedTask.projectId,
          csfId:
            updatedTask.csfId ||
            null,
          creatorId:
            user.id,
          assigneeIds: [
            user.id,
          ],
          title,
          description:
            `Derived from parent task: ${updatedTask.title}`,
          priority:
            updatedTask.priority ||
            "MEDIUM",
          parentTaskId:
            updatedTask.id,
          level: 1,
          derivedFromOutcomeIndex:
            i,
          deadline:
            updatedTask.deadline ||
            null,
          status:
            "ASSIGNED",
          expectedOutcome:
            [],
          progress: 0,
          isAtRisk: false,
        });
      }
    }

    /* ------------------------------------------
       UPWARD PARENT SYNC
    ------------------------------------------ */
    if (
      updatedTask.parentTaskId
    ) {
      await syncParentFromSubtasks(
        updatedTask.parentTaskId
      );
    }

    /* ------------------------------------------
       AUTO RESOLVE INTERNAL DEPENDENCY BLOCKERS
    ------------------------------------------ */
    if (
      String(
        updatedTask.status
      ).toUpperCase() ===
      "COMPLETED"
    ) {
      await autoResolveDependentTasks(
        updatedTask.id
      );
    }
  } catch (
    postCommitError
  ) {
    console.error(
      "Post-commit operation failed:",
      postCommitError
    );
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
      lock: t.LOCK.UPDATE,
    });

    if (!task) {
      throw new Error("Task not found");
    }

    /* ==========================================
       ROLE VALIDATION
    ========================================== */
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
