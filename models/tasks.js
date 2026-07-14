const sequelize = require("../config/db");
const { DataTypes } = require("sequelize");

const Task = sequelize.define("Task", {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },

  // 🔥 FIXED — match PIS
  projectId: {
    type: DataTypes.STRING,
    allowNull: false,
  },

targetId: {
  type: DataTypes.UUID,
  allowNull: false,
},

targetType: {
  type: DataTypes.ENUM(
    "KRA",
    "SUB_KRA"
  ),
  allowNull: false,
},

  creatorId: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  assigneeIds: {
    type: DataTypes.JSON,
    allowNull: false,
    defaultValue: [],
  },

  title: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },

  description: DataTypes.TEXT,

  expectedOutcome: {
    type: DataTypes.JSON,
    allowNull: false,
    defaultValue: [],
  },

  priority: {
    type: DataTypes.ENUM("LOW", "MEDIUM", "HIGH"),
    allowNull: false,
  },

  previousStatus: {
  type: DataTypes.STRING,
  allowNull: true,
},

pauseReasonType: {
  type: DataTypes.STRING,
  allowNull: true,
},

pauseReasonCode: {
  type: DataTypes.STRING,
  allowNull: true,
},

pausedAt: {
  type: DataTypes.DATE,
  allowNull: true,
},

resumedAt: {
  type: DataTypes.DATE,
  allowNull: true,
},

 status: {
  type: DataTypes.ENUM(
    "ASSIGNED",
    "ACCEPTED",
    "IN_PROGRESS",
    "UNDER_REVIEW",
    "MARK_AS_DONE",
    "READY_FOR_REVIEW",
    "SUBMITTED",
    "BLOCKER_PENDING_APPROVAL",
    "BLOCKED",
    "NEGOTIATION",
      "REJECTED",
    "COMPLETED",
    "MISSED",
    "FAILED"
  ),
  defaultValue: "ASSIGNED",
},

  parentTaskId: {
    type: DataTypes.UUID,
    allowNull: true,
  },

  level: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },

  startDate: DataTypes.DATE,

  deadline: {
    type: DataTypes.DATE,
    allowNull: false,
  },

  acceptanceSLA: DataTypes.INTEGER,

  progress: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },

  isAtRisk: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  submittedAt: DataTypes.DATE,

blockReason: DataTypes.TEXT,

rejectionReason: DataTypes.TEXT,

negotiationRequested: {
  type: DataTypes.BOOLEAN,
  defaultValue: false,
},

proposedDeadline: DataTypes.DATE,
derivedFromOutcomeIndex: {
  type: DataTypes.INTEGER,
  allowNull: true
},


completedAt: {
  type: DataTypes.DATE,
  allowNull: true,
},


blockerType: {
  type: DataTypes.STRING,
  allowNull: true,
  validate: {
    isIn: [[
      "DEPENDENCY_TASK",
      "REQUIREMENTS_MISSING",
      "EXTERNAL_DEPENDENCY",
      "OTHER"
    ]]
  }
},
blockedByTaskId: {
  type: DataTypes.UUID,
  allowNull: true,
},
missingRequirements: DataTypes.JSON,
externalDependencyName: DataTypes.STRING,
externalDependencyEta: DataTypes.DATE,
blockReason: DataTypes.TEXT,
needsRework: {
  type: DataTypes.BOOLEAN,
  defaultValue: false,
},

reworkReason: {
  type: DataTypes.TEXT,
  allowNull: true,
},

reworkRequestedAt: {
  type: DataTypes.DATE,
  allowNull: true,
},
},
 {
  tableName: "tasks",
  timestamps: true,
});

module.exports = Task;
