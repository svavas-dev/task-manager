const sequelize = require("../config/db");
const { DataTypes } = require("sequelize");


const TaskActivity = sequelize.define("TaskActivity", {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },

  taskId: {
    type: DataTypes.UUID,
    allowNull: false,
  },

  projectId: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  actionType: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  performedBy: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  previousState: {
    type: DataTypes.JSON,
    allowNull: true,
  },

  newState: {
    type: DataTypes.JSON,
    allowNull: true,
  },

  metadata: {
    type: DataTypes.JSON,
    allowNull: true,
  },

  ipAddress: {
    type: DataTypes.STRING,
    allowNull: true,
  },

  userAgent: {
    type: DataTypes.STRING,
    allowNull: true,
  },

}, {
  tableName: "task_activities",
  timestamps: true,
  updatedAt: false, // 🔥 CRITICAL — audit logs are immutable
});
module.exports = TaskActivity