
const sequelize = require("../config/db");
const { DataTypes } = require("sequelize");

const Task = sequelize.define(
  "Task",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },

    // =========================================================
    // CONTEXT / OWNERSHIP
    // =========================================================

    // PIS:
    //   projectId = PIS project ID
    //
    // EVENT:
    //   projectId = NULL
    //   eventId  = Event/Hackathon ID
    //   teamId   = Team ID
    projectId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    // Hackathon / Event ID
    eventId: {
      type: DataTypes.STRING,
      allowNull: true,
      defaultValue: null,
    },

    // Hackathon team ID
    teamId: {
      type: DataTypes.STRING,
      allowNull: true,
      defaultValue: null,
    },

    // Identifies whether the task belongs to PIS or Event/Hackathon
    context: {
      type: DataTypes.ENUM("PIS", "EVENT"),
      allowNull: false,
      defaultValue: "PIS",
    },

    // =========================================================
    // PIS TARGET
    // =========================================================

    // NULL for EVENT tasks
    targetId: {
      type: DataTypes.UUID,
      allowNull: true,
      defaultValue: null,
    },

    // NULL for EVENT tasks
    targetType: {
      type: DataTypes.ENUM("KRA", "SUB_KRA"),
      allowNull: true,
      defaultValue: null,
    },

    // =========================================================
    // TASK CREATION
    // =========================================================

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

    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    expectedOutcome: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
    },

    // =========================================================
    // TASK STATUS / PRIORITY
    // =========================================================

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

    // =========================================================
    // TASK HIERARCHY
    // =========================================================

    parentTaskId: {
      type: DataTypes.UUID,
      allowNull: true,
    },

    level: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },

    // =========================================================
    // DATES / SLA
    // =========================================================

    startDate: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    deadline: {
      type: DataTypes.DATE,
      allowNull: false,
    },

    acceptanceSLA: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },

    // =========================================================
    // PROGRESS
    // =========================================================

    progress: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },

    isAtRisk: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },

    submittedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    completedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    // =========================================================
    // BLOCKERS
    // =========================================================

    blockReason: {
      type: DataTypes.TEXT,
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
          "OTHER",
        ]],
      },
    },

    blockedByTaskId: {
      type: DataTypes.UUID,
      allowNull: true,
    },

    missingRequirements: {
      type: DataTypes.JSON,
      allowNull: true,
    },

    externalDependencyName: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    externalDependencyEta: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    // =========================================================
    // REJECTION / REWORK
    // =========================================================

    rejectionReason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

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

    // =========================================================
    // NEGOTIATION
    // =========================================================

    negotiationRequested: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },

    proposedDeadline: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    // =========================================================
    // OUTCOME
    // =========================================================

    derivedFromOutcomeIndex: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
  },
  {
    tableName: "tasks",
    timestamps: true,
  }
);

module.exports = Task;
