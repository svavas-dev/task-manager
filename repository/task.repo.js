const {
  Task,
  TaskComment,
  TaskAttachment,
  TaskVersion
} = require("../models");

const { Op, fn, col, where } = require("sequelize");

exports.findAssignedTasks = (projectId, userId) =>
  Task.findAll({
    where: {
      projectId,
      [Op.and]: [
        where(
          fn("JSON_CONTAINS", col("assigneeIds"), `"${userId}"`),
          1
        )
      ]
    }
  });

exports.findAssignedTasksByStatus = (projectId, userId, status) =>
  Task.findAll({
    where: {
      projectId,
      status,
      [Op.and]: [
        where(
          fn("JSON_CONTAINS", col("assigneeIds"), `"${userId}"`),
          1
        )
      ]
    }
  });

exports.create = async (taskData) => {
  return await Task.create(taskData);
};

exports.findByProject = async (projectId) => {
  const tasks = await Task.findAll({
    where: { projectId }
  });

  return tasks;
};

exports.findByStatus = (projectId, status) =>
  Task.findAll({
    where: { projectId, status }
  });

exports.findByIdWithRelations = async (taskId) => {
  return Task.findByPk(taskId, {
    include: [
      {
        model: Task,
        as: "subtasks",
      },

      {
        model: TaskComment,
        as: "comments",
      },

      {
        model: TaskAttachment,
        as: "taskAttachments",
      },

      {
        model: TaskVersion,
        as: "versions",
      },
    ],
  });
};

exports.findById = (taskId) =>
  Task.findByPk(taskId);