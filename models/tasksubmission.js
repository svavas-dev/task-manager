// models/taskSubmission.js

const sequelize = require("../config/db");
const { DataTypes } = require("sequelize");

const TaskSubmission = sequelize.define("TaskSubmission", {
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

  submittedBy: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  versionNumber: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },

  description: {
    type: DataTypes.TEXT,
    allowNull: false,
  },

  status: {
    type: DataTypes.ENUM("PENDING", "APPROVED", "REJECTED"),
    defaultValue: "PENDING",
  },

  reviewedBy: {
    type: DataTypes.STRING,
    allowNull: true,
  },

  reviewComment: {
    type: DataTypes.TEXT,
    allowNull: true,
  },

  reviewedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  submissionId: {
  type: DataTypes.UUID,
  allowNull: true,
}

}, {
  tableName: "task_submissions",
  timestamps: true,
});

module.exports = TaskSubmission;
