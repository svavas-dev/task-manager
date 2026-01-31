const Task = require("../models/tasks");

exports.create = async (taskData) => {
  return await Task.create(taskData);
};




const { Op } = require("sequelize");

exports.findByProject = async (projectId) => {
  console.log("🔎 RAW PROJECT ID RECEIVED:", projectId);
  const tasks = await Task.findAll({ where: { projectId } });
  console.log("🔎 RAW TASKS FROM DB:", tasks);
  return tasks;
};

exports.findAssignedTasks = (projectId, userId) =>
  Task.findAll({
    where: {
      projectId,
      assigneeIds: { [Op.contains]: [userId] },
    },
  });

exports.findByStatus = (projectId, status) =>
  Task.findAll({ where: { projectId, status } });

exports.findAssignedTasksByStatus = (projectId, userId, status) =>
  Task.findAll({
    where: {
      projectId,
      status,
      assigneeIds: { [Op.contains]: [userId] },
    },
  });

exports.findById = (taskId) => Task.findByPk(taskId);
