const sequelize = require("../config/db");
const { DataTypes } = require("sequelize");

const TaskComment = sequelize.define("TaskComment", {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },

  taskId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: "tasks", key: "id" },
    onDelete: "CASCADE",
  },

  userId: {
    type: DataTypes.STRING, // same as creatorId
    allowNull: false,
  },

  message: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
}, {
  tableName: "task_comments",
  timestamps: true,
});
module.exports = TaskComment