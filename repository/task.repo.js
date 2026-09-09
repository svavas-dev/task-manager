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

exports.findByTeam = async (teamId) => {
  return await Task.findAll({
    where: {
      [Op.or]: [
        { teamId: teamId },
        { projectId: teamId }
      ]
    },
    order: [["createdAt", "DESC"]]
  });
};

exports.findAssignedTasksByTeam = (teamId, userId) =>
  Task.findAll({
    where: {
      [Op.or]: [
        { teamId: teamId },
        { projectId: teamId }
      ],
      [Op.and]: [
        where(
          fn("JSON_CONTAINS", col("assigneeIds"), `"${userId}"`),
          1
        )
      ]
    },
    order: [["createdAt", "DESC"]]
  });

exports.findByTeamAndStatus = (teamId, status) =>
  Task.findAll({
    where: {
      [Op.or]: [
        { teamId: teamId },
        { projectId: teamId }
      ],
      status
    },
    order: [["createdAt", "DESC"]]
  });

exports.findAssignedTasksByTeamAndStatus = (teamId, userId, status) =>
  Task.findAll({
    where: {
      [Op.or]: [
        { teamId: teamId },
        { projectId: teamId }
      ],
      status,
      [Op.and]: [
        where(
          fn("JSON_CONTAINS", col("assigneeIds"), `"${userId}"`),
          1
        )
      ]
    },
    order: [["createdAt", "DESC"]]
  });