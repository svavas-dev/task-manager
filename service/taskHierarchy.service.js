const { Task } = require("../models");

exports.syncParentFromSubtasks = async (parentId) => {
  const parent = await Task.findByPk(parentId);
  if (!parent) return;

  const subtasks = await Task.findAll({
    where: { parentTaskId: parentId }
  });

  if (!subtasks.length) return;

  /* ---------------- PROGRESS ---------------- */
  const avgProgress =
    subtasks.reduce((sum, t) => sum + t.progress, 0) / subtasks.length;

  parent.progress = Math.round(avgProgress);

  /* ---------------- STATUS ---------------- */
 /* ---------------- STATUS ---------------- */
const statuses = subtasks.map(t => t.status);

const allCompleted = statuses.every(s => s === "COMPLETED");
const allReview = statuses.every(s => s === "UNDER_REVIEW" || s === "COMPLETED");
const anyBlocked = statuses.includes("BLOCKED");
const anyInProgress = statuses.includes("IN_PROGRESS");
const anyAssigned = statuses.includes("ASSIGNED");

if (allCompleted) {
  parent.status = "COMPLETED";
} else if (anyBlocked) {
  parent.status = "BLOCKED";
} else if (allReview) {
  parent.status = "UNDER_REVIEW";   // ⭐ THIS FIXES YOUR ISSUE
} else if (anyInProgress) {
  parent.status = "IN_PROGRESS";
} else if (anyAssigned) {
  parent.status = "ASSIGNED";
} else {
  parent.status = "ACCEPTED";
}

  /* ---------------- RISK ---------------- */
  const risk = subtasks.some(t => t.isAtRisk);
  parent.isAtRisk = risk;

  await parent.save();
};
