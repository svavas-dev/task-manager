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

  parent.progress = Math.round(
    subtasks.reduce((s, t) => s + (t.progress || 0), 0) / subtasks.length
  );

  const allCompleted = statuses.every(s => s === "COMPLETED");
  const anyBlocked = statuses.includes("BLOCKED");
  const anyInProgress = statuses.includes("IN_PROGRESS");
  const anyAssigned = statuses.includes("ASSIGNED");

  if (allCompleted) parent.status = "COMPLETED";
  else if (anyBlocked) parent.status = "BLOCKED";
  else if (anyInProgress) parent.status = "IN_PROGRESS";
  else if (anyAssigned) parent.status = "ASSIGNED";
  else parent.status = "ACCEPTED";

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
       2️⃣ AUTH CHECK
    ===================================================== */
    const role = await getRoleSafe(task.projectId, user.id, token);
    if (!role) throw new Error("User not part of project");

    const isAssignee = task.assigneeIds?.includes(user.id);
    if (role === "TEAM_MEMBER" && !isAssignee)
      throw new Error("You are not assigned to this task");

    /* =====================================================
       3️⃣ WORKFLOW
    ===================================================== */
    const currentStatus = task.status;
    const nextStatus = getNextStatus(currentStatus, action, role);

    await saveTaskVersion(task, user.id, `${action}: ${currentStatus} → ${nextStatus}`);
    await applyActionEffects(task, action, payload, user);

    /* =====================================================
       4️⃣ AUTO OUTCOME → SUBTASK BREAKDOWN
    ===================================================== */
    if (action === "ACCEPT_TASK" && task.level === 0) {
      console.log("🧩 Breaking outcomes into subtasks...");

      let outcomes = Array.isArray(task.expectedOutcome)
        ? task.expectedOutcome
        : [];

      outcomes = outcomes.flat(Infinity).filter(Boolean);

      console.log("🧾 Normalized outcomes:", outcomes);

      for (let i = 0; i < outcomes.length; i++) {
        const title = String(outcomes[i]).trim();
        if (!title) continue;

        const exists = await Task.findOne({
          where: {
            parentTaskId: task.id,
            derivedFromOutcomeIndex: i,
          },
        });

        if (exists) {
          console.log("⚠️ Subtask already exists for index:", i);
          continue;
        }

        try {
          const subtask = await Task.create({
            projectId: task.projectId,
            csfId: task.csfId || null,
            creatorId: user.id,
            assigneeIds: [user.id],
            title: title,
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

          console.log("✅ SUBTASK CREATED:", subtask.id);

        } catch (err) {
          console.error("❌ SUBTASK CREATION FAILED:", err.message);
          throw err;
        }
      }
    }

    /* =====================================================
       5️⃣ SAVE TASK STATUS
    ===================================================== */
    task.status = nextStatus;
    task.lastUpdatedBy = user.id;
    task.lastAction = action;
    await task.save();

    /* =====================================================
       6️⃣ SYNC PARENT IF THIS IS SUBTASK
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

