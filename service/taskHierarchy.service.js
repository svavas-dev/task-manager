const { Task } = require("../models");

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