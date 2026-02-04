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
  const statuses = subtasks.map(t => t.status);

  if (statuses.every(s => s === "COMPLETED")) {
    parent.status = "COMPLETED";
  } else if (statuses.includes("BLOCKED")) {
    parent.status = "BLOCKED";
  } else if (statuses.includes("IN_PROGRESS")) {
    parent.status = "IN_PROGRESS";
  } else if (statuses.every(s => s === "ASSIGNED")) {
    parent.status = "ASSIGNED";
  } else {
    parent.status = "ACCEPTED";
  }

  /* ---------------- RISK ---------------- */
  const risk = subtasks.some(t => t.isAtRisk);
  parent.isAtRisk = risk;

  await parent.save();
};
