const sequelize = require("../config/db");

const Task = require("./tasks");
const TaskVersion = require("./taskversion");
const TaskComment = require("./taskComment");
const TaskAttachment = require("./taskAttachement");

// ================= TASK RELATIONS =================

// 🔹 Versions (history)
Task.hasMany(TaskVersion, { foreignKey: "taskId", as: "versions" });
TaskVersion.belongsTo(Task, { foreignKey: "taskId" });

// 🔹 Comments
Task.hasMany(TaskComment, { foreignKey: "taskId", as: "comments" });
TaskComment.belongsTo(Task, { foreignKey: "taskId" });

// 🔹 Attachments
Task.hasMany(TaskAttachment, { foreignKey: "taskId", as: "attachments" });
TaskAttachment.belongsTo(Task, { foreignKey: "taskId" });

// 🔥 SELF RELATION (Parent Task → Subtasks)
Task.hasMany(Task, {
  as: "subtasks",
  foreignKey: "parentTaskId",
});

Task.belongsTo(Task, {
  as: "parentTask",
  foreignKey: "parentTaskId",
});

module.exports = {
  sequelize,
  Task,
  TaskVersion,
  TaskComment,
  TaskAttachment,
};
