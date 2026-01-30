const sequelize = require("../config/db");   // ✅ Import Sequelize instance
const Task = require("./tasks");        // ✅ Correct file name

// Self association (subtasks)
Task.hasMany(Task, {
  as: "subtasks",
  foreignKey: "parentTaskId",
});

// Parent relation
Task.belongsTo(Task, {
  as: "parent",
  foreignKey: "parentTaskId",
});

module.exports = {
  sequelize,   // ⭐ CRITICAL — server needs this
  Task,
};
