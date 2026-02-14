const sequelize = require("../config/db");
const { DataTypes } = require("sequelize");

const TaskAttachment = sequelize.define("TaskAttachment", {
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

  fileName: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  fileUrl: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  uploadedBy: {
    type: DataTypes.STRING, // matches creatorId type
    allowNull: false,
  },
  submissionId: {
  type: DataTypes.UUID,
  allowNull: false,
  references: { model: "task_submissions", key: "id" },
  onDelete: "CASCADE",
}

}, {
  tableName: "task_attachments",
  timestamps: true,
});

module.exports = TaskAttachment;
