const sequelize = require("../config/db");
const { DataTypes } = require("sequelize");

const TaskVersion = sequelize.define("TaskVersion", {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },

  taskId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: "tasks",
      key: "id",
    },
    onDelete: "CASCADE",
  },

  versionNumber: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },

  snapshot: {
    type: DataTypes.JSON,
    allowNull: false,
  },

  changedBy: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  changeReason: DataTypes.STRING,
}, {
  tableName: "task_versions",
  timestamps: true,
});

module.exports = TaskVersion;
