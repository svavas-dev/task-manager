// services/taskAnalytics.service.js

const { Op, fn, col, literal } = require("sequelize");
const {
  Task,
  TaskVersion,
  TaskActivity,
  TaskSubmission,
} = require("../models");

exports.getTaskStateDistribution = async (projectId) => {

  const rows = await Task.findAll({
    where: { projectId },
    attributes: [
      "status",
      [fn("COUNT", col("id")), "count"],
    ],
    group: ["status"],
    raw: true,
  });

  return rows.map(r => ({
    status: r.status,
    count: Number(r.count),
  }));
};

exports.getWorkflowFunnel = async (projectId) => {

  const statuses = [
    "ASSIGNED",
    "ACCEPTED",
    "IN_PROGRESS",
    "SUBMITTED",
    "UNDER_REVIEW",
    "COMPLETED",
  ];

  const result = {};

  for (const status of statuses) {

    result[status] = await Task.count({
      where: {
        projectId,
        status,
      },
    });
  }

  return result;
};

exports.getExecutionEfficiency = async (projectId) => {

  const total = await Task.count({
    where: { projectId },
  });

  const completed = await Task.count({
    where: {
      projectId,
      status: "COMPLETED",
    },
  });

  return {
    total,
    completed,
    efficiency:
      total === 0
        ? 0
        : ((completed / total) * 100).toFixed(2),
  };
};

exports.getBlockerTypeDistribution = async (projectId) => {

  const rows = await Task.findAll({
    where: {
      projectId,
      blockerType: {
        [Op.ne]: null,
      },
    },
    attributes: [
      "blockerType",
      [fn("COUNT", col("id")), "count"],
    ],
    group: ["blockerType"],
    raw: true,
  });

  return rows;
};

exports.getAverageBlockResolutionTime = async (projectId) => {

  const blockedTasks = await Task.findAll({
    where: {
      projectId,
      pausedAt: {
        [Op.ne]: null,
      },
      resumedAt: {
        [Op.ne]: null,
      },
    },
    raw: true,
  });

  let totalHours = 0;

  blockedTasks.forEach(task => {

    const paused = new Date(task.pausedAt);
    const resumed = new Date(task.resumedAt);

    totalHours +=
      (resumed - paused) / (1000 * 60 * 60);
  });

  return {
    averageHours:
      blockedTasks.length
        ? totalHours / blockedTasks.length
        : 0,
  };
};
exports.getCriticalBlockingTasks = async (projectId) => {

  const rows = await Task.findAll({
    where: {
      projectId,
      blockedByTaskId: {
        [Op.ne]: null,
      },
    },
    attributes: [
      "blockedByTaskId",
      [fn("COUNT", col("id")), "blockedCount"],
    ],
    group: ["blockedByTaskId"],
    order: [
      [literal("blockedCount"), "DESC"],
    ],
    raw: true,
  });

  return rows;
};

exports.getMissingRequirementAnalytics = async (projectId) => {

  const blockedTasks = await Task.findAll({
    where: {
      projectId,
      blockerType: "REQUIREMENTS_MISSING",
    },
    raw: true,
  });

  const frequency = {};

  blockedTasks.forEach(task => {

    const reqs = task.missingRequirements || [];

    reqs.forEach(r => {

      frequency[r] =
        (frequency[r] || 0) + 1;
    });
  });

  return frequency;
};



/* =====================================================
   HELPERS
===================================================== */

const msToDays = (ms) => {
  return Number(
    (ms / (1000 * 60 * 60 * 24)).toFixed(2)
  );
};

const msToHours = (ms) => {
  return Number(
    (ms / (1000 * 60 * 60)).toFixed(2)
  );
};

const average = (arr) => {
  if (!arr.length) return 0;

  return (
    arr.reduce((a, b) => a + b, 0) /
    arr.length
  );
};

/* =====================================================
   1️⃣ TEAM PERFORMANCE ANALYTICS
===================================================== */

/* =========================================
   AVG ACCEPTANCE SPEED
   ASSIGNED → ACCEPTED
========================================= */

exports.getAverageAcceptanceTime =
  async (projectId) => {

 const versions = await TaskVersion.findAll({
  include: [
    {
      model: Task,
      where: { projectId },
      attributes: [],
    },
  ],
  order: [
    ["taskId", "ASC"],
    ["createdAt", "ASC"],
  ],
  raw: true,
});

    const grouped = {};

    versions.forEach((v) => {

      if (!grouped[v.taskId]) {
        grouped[v.taskId] = [];
      }

      grouped[v.taskId].push(v);
    });

    const durations = [];

    Object.values(grouped).forEach(
      (history) => {

        let assignedAt = null;
        let acceptedAt = null;

        history.forEach((h) => {

          if (
            h.status === "ASSIGNED"
          ) {
            assignedAt =
              new Date(h.createdAt);
          }

          if (
            h.status === "ACCEPTED"
          ) {
            acceptedAt =
              new Date(h.createdAt);
          }
        });

        if (
          assignedAt &&
          acceptedAt
        ) {

          durations.push(
            msToHours(
              acceptedAt -
                assignedAt
            )
          );
        }
      }
    );

    return {
      averageAcceptanceHours:
        average(durations),

      samples: durations.length,
    };
  };

/* =========================================
   AVG WORK START DELAY
   ACCEPTED → IN_PROGRESS
========================================= */

exports.getAverageStartDelay =
  async (projectId) => {

    const versions = await TaskVersion.findAll({
  include: [
    {
      model: Task,
      where: { projectId },
      attributes: [],
    },
  ],
  order: [
    ["taskId", "ASC"],
    ["createdAt", "ASC"],
        ],
        raw: true,
      });

    const grouped = {};

    versions.forEach((v) => {

      if (!grouped[v.taskId]) {
        grouped[v.taskId] = [];
      }

      grouped[v.taskId].push(v);
    });

    const durations = [];

    Object.values(grouped).forEach(
      (history) => {

        let acceptedAt = null;
        let startedAt = null;

        history.forEach((h) => {

          if (
            h.status === "ACCEPTED"
          ) {
            acceptedAt =
              new Date(h.createdAt);
          }

          if (
            h.status ===
            "IN_PROGRESS"
          ) {
            startedAt =
              new Date(h.createdAt);
          }
        });

        if (
          acceptedAt &&
          startedAt
        ) {

          durations.push(
            msToHours(
              startedAt -
                acceptedAt
            )
          );
        }
      }
    );

    return {
      averageStartDelayHours:
        average(durations),

      samples: durations.length,
    };
  };

/* =========================================
   REWORK RATE
========================================= */

exports.getReworkRate =
  async (projectId) => {

    const rejected =
      await TaskActivity.count({
        where: {
          projectId,
          actionType:
            "REJECT_WORK",
        },
      });

    const submitted =
      await TaskActivity.count({
        where: {
          projectId,
          actionType:
            "SUBMIT_WORK",
        },
      });

    return {
      totalRejected: rejected,
      totalSubmitted: submitted,

      reworkRate:
        submitted === 0
          ? 0
          : Number(
              (
                rejected /
                submitted
              ).toFixed(2)
            ),
    };
  };

/* =========================================
   NEGOTIATION FREQUENCY
========================================= */

exports.getNegotiationFrequency =
  async (projectId) => {

    const rows =
      await Task.findAll({
        where: {
          projectId,
          negotiationRequested:
            true,
        },

        attributes: [
          "creatorId",

          [
            fn(
              "COUNT",
              col("id")
            ),
            "count",
          ],
        ],

        group: ["creatorId"],

        raw: true,
      });

    return rows.map((r) => ({
      userId: r.creatorId,
      negotiations:
        Number(r.count),
    }));
  };

/* =====================================================
   2️⃣ RISK ANALYTICS
===================================================== */

/* =========================================
   DYNAMIC TASK RISK SCORE
========================================= */

exports.calculateTaskRiskScore =
  (task) => {

    let score = 0;

    if (
      task.status ===
      "BLOCKED"
    ) {
      score += 20;
    }

    if (
      task.blockerType ===
      "DEPENDENCY_TASK"
    ) {
      score += 15;
    }

    if (
      task.negotiationRequested
    ) {
      score += 10;
    }

    if (task.isAtRisk) {
      score += 20;
    }

    if (
      task.deadline &&
      new Date(task.deadline) <
        new Date()
    ) {
      score += 25;
    }

    if (
      task.status ===
      "MISSED"
    ) {
      score += 30;
    }

    if (
      task.status ===
      "FAILED"
    ) {
      score += 40;
    }

    return Math.min(
      score,
      100
    );
  };

/* =========================================
   PROJECT RISK HEATMAP
========================================= */

exports.getProjectRiskHeatmap =
  async (projectId) => {

    const tasks =
      await Task.findAll({
        where: { projectId },
        raw: true,
      });

    const csfMap = {};

    tasks.forEach((task) => {

      const risk =
        exports.calculateTaskRiskScore(
          task
        );

      if (
        !csfMap[task.csfId]
      ) {

        csfMap[
          task.csfId
        ] = {
          totalRisk: 0,
          taskCount: 0,
        };
      }

      csfMap[
        task.csfId
      ].totalRisk += risk;

      csfMap[
        task.csfId
      ].taskCount += 1;
    });

    Object.keys(csfMap).forEach(
      (csfId) => {

        csfMap[
          csfId
        ].averageRisk =
          Number(
            (
              csfMap[csfId]
                .totalRisk /
              csfMap[csfId]
                .taskCount
            ).toFixed(2)
          );
      }
    );

    return csfMap;
  };

/* =====================================================
   3️⃣ DEPENDENCY ANALYTICS
===================================================== */

/* =========================================
   DEPENDENCY CHAIN DEPTH
========================================= */

const calculateDepth = (
  taskId,
  map
) => {

  let depth = 0;

  let current = map[taskId];

  while (
    current?.blockedByTaskId
  ) {

    depth++;

    current =
      map[
        current
          .blockedByTaskId
      ];
  }

  return depth;
};

exports.getDependencyDepths =
  async (projectId) => {

    const tasks =
      await Task.findAll({
        where: { projectId },
        raw: true,
      });

    const map = {};

    tasks.forEach((t) => {
      map[t.id] = t;
    });

    return tasks.map((t) => ({
      taskId: t.id,
      title: t.title,

      dependencyDepth:
        calculateDepth(
          t.id,
          map
        ),
    }));
  };

/* =========================================
   CASCADING FAILURE RISK
========================================= */

exports.getCascadeRisk =
  async (projectId) => {

    const tasks =
      await Task.findAll({
        where: { projectId },
        raw: true,
      });

    const dependencyCount =
      {};

    tasks.forEach((task) => {

      if (
        task.blockedByTaskId
      ) {

        dependencyCount[
          task
            .blockedByTaskId
        ] =
          (
            dependencyCount[
              task
                .blockedByTaskId
            ] || 0
          ) + 1;
      }
    });

    return Object.entries(
      dependencyCount
    ).map(
      ([
        taskId,
        affectedTasks,
      ]) => ({
        taskId,

        affectedTasks,

        cascadeRisk:
          Math.min(
            affectedTasks *
              10,
            100
          ),
      })
    );
  };

/* =====================================================
   4️⃣ TIMELINE ANALYTICS
===================================================== */

/* =========================================
   SCHEDULE VARIANCE
========================================= */

exports.getScheduleVariance =
  (task) => {

    if (
      !task.startDate ||
      !task.completedAt ||
      !task.deadline
    ) {
      return null;
    }

    const planned =
      new Date(
        task.deadline
      ) -
      new Date(
        task.startDate
      );

    const actual =
      new Date(
        task.completedAt
      ) -
      new Date(
        task.startDate
      );

    return {
      plannedDays:
        msToDays(planned),

      actualDays:
        msToDays(actual),

      varianceDays:
        msToDays(
          actual - planned
        ),
    };
  };

/* =========================================
   PROJECT TIMELINE VARIANCE
========================================= */

exports.getProjectTimelineVariance =
  async (projectId) => {

    const tasks =
      await Task.findAll({
        where: {
          projectId,
          completedAt: {
            [Op.ne]: null,
          },
        },
        raw: true,
      });

    return tasks.map((t) => ({
      taskId: t.id,
      title: t.title,

      variance:
        exports.getScheduleVariance(
          t
        ),
    }));
  };

/* =========================================
   TIME LOST TO BLOCKERS
========================================= */

exports.getTotalBlockedTime =
  async (projectId) => {

    const tasks =
      await Task.findAll({
        where: {
          projectId,

          pausedAt: {
            [Op.ne]: null,
          },

          resumedAt: {
            [Op.ne]: null,
          },
        },

        raw: true,
      });

    let total = 0;

    tasks.forEach((task) => {

      total +=
        new Date(
          task.resumedAt
        ) -
        new Date(
          task.pausedAt
        );
    });

    return {
      lostDays:
        msToDays(total),

      lostHours:
        msToHours(total),
    };
  };

/* =====================================================
   5️⃣ SUBTASK ANALYTICS
===================================================== */

/* =========================================
   OUTCOME COMPLETION ACCURACY
========================================= */

exports.getOutcomeCompletionAccuracy =
  async (parentTaskId) => {

    const subtasks =
      await Task.findAll({
        where: {
          parentTaskId,
        },
        raw: true,
      });

    const completed =
      subtasks.filter(
        (s) =>
          s.status ===
          "COMPLETED"
      ).length;

    return {
      total:
        subtasks.length,

      completed,

      accuracy:
        subtasks.length ===
        0
          ? 0
          : Number(
              (
                completed /
                subtasks.length
              ).toFixed(2)
            ),
    };
  };

/* =========================================
   OUTCOME GRANULARITY
========================================= */

exports.getOutcomeGranularity =
  async (projectId) => {

    const parents =
      await Task.findAll({
        where: {
          projectId,
          level: 0,
        },
        raw: true,
      });

    return parents.map((p) => {

      const count =
        p.expectedOutcome
          ?.length || 0;

      let category =
        "NORMAL";

      if (count <= 1) {
        category =
          "TOO_VAGUE";
      }

      if (count >= 10) {
        category =
          "OVER_FRAGMENTED";
      }

      return {
        taskId: p.id,
        title: p.title,
        outcomeCount: count,
        category,
      };
    });
  };

/* =====================================================
   6️⃣ ML FEATURE GENERATION
===================================================== */

exports.generateTaskMLFeatures =
  (task) => {

    return {

      riskScore:
        exports.calculateTaskRiskScore(
          task
        ),

      isBlocked:
        task.status ===
        "BLOCKED"
          ? 1
          : 0,

      negotiationCount:
        task.negotiationRequested
          ? 1
          : 0,

      overdue:
        new Date(
          task.deadline
        ) < new Date()
          ? 1
          : 0,

      dependency:
        task.blockedByTaskId
          ? 1
          : 0,

      priority:
        task.priority,

      isAtRisk:
        task.isAtRisk
          ? 1
          : 0,

      progress:
        task.progress || 0,
    };
  };

/* =====================================================
   7️⃣ STUDENT PROJECT ANALYTICS
===================================================== */

/* =========================================
   WORKLOAD DISTRIBUTION
========================================= */

exports.getWorkloadDistribution =
  async (projectId) => {

    const tasks =
      await Task.findAll({
        where: { projectId },
        raw: true,
      });

    const distribution =
      {};

    tasks.forEach((task) => {

      (
        task.assigneeIds ||
        []
      ).forEach((id) => {

        distribution[id] =
          (
            distribution[id] ||
            0
          ) + 1;
      });
    });

    return distribution;
  };

/* =========================================
   GHOST CONTRIBUTORS
========================================= */

exports.getInactiveMembers =
  async (projectId) => {

    const tasks =
      await Task.findAll({
        where: { projectId },
        raw: true,
      });

    const activity =
      {};

    tasks.forEach((task) => {

      (
        task.assigneeIds ||
        []
      ).forEach((id) => {

        if (!activity[id]) {

          activity[id] = {
            assigned: 0,
            completed: 0,
          };
        }

        activity[
          id
        ].assigned += 1;

        if (
          task.status ===
          "COMPLETED"
        ) {

          activity[
            id
          ].completed += 1;
        }
      });
    });

    return Object.entries(
      activity
    )
      .filter(
        ([_, stats]) =>
          stats.completed ===
          0
      )
      .map(
        ([userId, stats]) => ({
          userId,
          ...stats,
        })
      );
  };

/* =========================================
   LAST MINUTE SUBMISSIONS
========================================= */

exports.getLastMinuteSubmissions =
  async (projectId) => {

    const submissions =
      await TaskSubmission.findAll({
        include: [
          {
            model: Task,
            where: {
              projectId,
            },
          },
        ],
        raw: true,
      });

    const risky = [];

    submissions.forEach((s) => {

      const deadline =
        new Date(
          s["Task.deadline"]
        );

      const submitted =
        new Date(
          s.createdAt
        );

      const diff =
        deadline - submitted;

      const hoursBefore =
        msToHours(diff);

      if (
        hoursBefore <= 24
      ) {

        risky.push({
          taskId:
            s.taskId,

          submissionId:
            s.id,

          hoursBeforeDeadline:
            hoursBefore,
        });
      }
    });

    return risky;
  };

/* =====================================================
   MASTER DASHBOARD ANALYTICS
===================================================== */

exports.getFullProjectAnalytics =
  async (projectId) => {

    return {

      teamPerformance: {

        acceptanceSpeed:
          await exports.getAverageAcceptanceTime(
            projectId
          ),

        startDelay:
          await exports.getAverageStartDelay(
            projectId
          ),

        reworkRate:
          await exports.getReworkRate(
            projectId
          ),

        negotiations:
          await exports.getNegotiationFrequency(
            projectId
          ),
      },

      risk: {

        heatmap:
          await exports.getProjectRiskHeatmap(
            projectId
          ),
      },

      dependencies: {

        chainDepths:
          await exports.getDependencyDepths(
            projectId
          ),

        cascadeRisk:
          await exports.getCascadeRisk(
            projectId
          ),
      },

      timeline: {

        blockedTime:
          await exports.getTotalBlockedTime(
            projectId
          ),

        scheduleVariance:
          await exports.getProjectTimelineVariance(
            projectId
          ),
      },

      subtasks: {

        granularity:
          await exports.getOutcomeGranularity(
            projectId
          ),
      },

      studentHealth: {

        workload:
          await exports.getWorkloadDistribution(
            projectId
          ),

        ghostContributors:
          await exports.getInactiveMembers(
            projectId
          ),

        deadlinePanic:
          await exports.getLastMinuteSubmissions(
            projectId
          ),
      },
    };
  };