const sequelize = require("../config/db");

const Task = require("./tasks");
const TaskVersion = require("./taskversion");
const TaskComment = require("./taskComment");
const TaskAttachment = require("./taskAttachement");

// RELATIONS
Task.hasMany(TaskVersion, { foreignKey: "taskId", as: "versions" });
TaskVersion.belongsTo(Task, { foreignKey: "taskId" });

Task.hasMany(TaskComment, { foreignKey: "taskId", as: "comments" });
TaskComment.belongsTo(Task, { foreignKey: "taskId" });

Task.hasMany(TaskAttachment, { foreignKey: "taskId", as: "attachments" });
TaskAttachment.belongsTo(Task, { foreignKey: "taskId" });

module.exports = {
  sequelize,
  Task,
  TaskVersion,
  TaskComment,
  TaskAttachment,
};
