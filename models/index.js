const sequelize = require("../config/db");
const Task = require("./tasks");
const TaskVersion = require("./taskversion");

// 🔁 Self-referencing (subtasks)
Task.hasMany(Task, {
  as: "subtasks",
  foreignKey: "parentTaskId",
});
Task.belongsTo(Task, {
  as: "parent",
  foreignKey: "parentTaskId",
});

// 🧾 Versioning
Task.hasMany(TaskVersion, {
  foreignKey: "taskId",
  as: "versions",
});
TaskVersion.belongsTo(Task, {
  foreignKey: "taskId",
});

module.exports = {
  sequelize,
  Task,
  TaskVersion,
};
