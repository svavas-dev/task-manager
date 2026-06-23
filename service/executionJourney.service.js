const { Task, TaskActivity } = require("../models");

const pisService =
  require("./external/pis.service");

  const generateTaskAnalytics = (
  task,
  activities
) => {

  let negotiationCount = 0;
  let blockerCount = 0;
  let reviewCycles = 0;
  let rejectionCount = 0;
  let reassignmentCount = 0;

  activities.forEach(a => {

    switch (a.action) {

      case "NEGOTIATE":
        negotiationCount++;
        break;

      case "RAISE_BLOCKER":
        blockerCount++;
        break;

      case "REJECT_WORK":
        reviewCycles++;
        break;

      case "REJECT_TASK":
        rejectionCount++;
        break;

      case "REASSIGN_TASK":
        reassignmentCount++;
        break;
    }
  });

  return {

    totalTransitions:
      activities.length,

    negotiationCount,

    blockerCount,

    reviewCycles,

    rejectionCount,

    reassignmentCount,
  };
};

const detectPatterns =
  (task, analytics) => {

    const patterns = [];

    if (
      analytics.negotiationCount >= 2
    ) {
      patterns.push(
        "NEGOTIATION_LOOP"
      );
    }

    if (
      analytics.reviewCycles >= 2
    ) {
      patterns.push(
        "REVIEW_LOOP"
      );
    }

    if (
      analytics.reassignmentCount >= 2
    ) {
      patterns.push(
        "OWNERSHIP_INSTABILITY"
      );
    }

    if (
      analytics.blockerCount >= 2
    ) {
      patterns.push(
        "RECURRING_BLOCKER"
      );
    }

    if (
      analytics.totalTransitions >= 15 &&
      task.progress < 50
    ) {
      patterns.push(
        "EXECUTION_CHURN"
      );
    }

    return patterns;
  };

  const generateInsights =
  (
    task,
    analytics,
    patterns
  ) => {

    const insights = [];

    if (
      task.status === "BLOCKED"
    ) {

      insights.push({

        severity: "HIGH",

        type: "BLOCKED",

        message:
          "Task is currently blocked"
      });
    }

    if (
      patterns.includes(
        "NEGOTIATION_LOOP"
      )
    ) {

      insights.push({

        severity: "HIGH",

        type:
          "NEGOTIATION_LOOP",

        message:
          `Task entered negotiation ${analytics.negotiationCount} times`
      });
    }

    if (
      patterns.includes(
        "REVIEW_LOOP"
      )
    ) {

      insights.push({

        severity: "MEDIUM",

        type:
          "REVIEW_LOOP",

        message:
          `Task re-entered review ${analytics.reviewCycles} times`
      });
    }

    if (
      patterns.includes(
        "EXECUTION_CHURN"
      )
    ) {

      insights.push({

        severity: "HIGH",

        type:
          "EXECUTION_CHURN",

        message:
          "Many transitions but low progress"
      });
    }

    if (
      task.status ===
      "COMPLETED"
    ) {

      insights.push({

        severity: "LOW",

        type: "SUCCESS",

        message:
          "Task completed successfully"
      });
    }

    return insights;
  };

  exports.generateExecutionJourney =
  async (
    projectId,
    token
  ) => {
    const [
  tasks,
  activities,
  csfs
] = await Promise.all([

  Task.findAll({
    where: { projectId },
    raw: true
  }),

  TaskActivity.findAll({
    where: { projectId },
    order: [
      ["createdAt", "ASC"]
    ],
    raw: true
  }),

  pisService.getProjectCSFs(
    projectId,
    token
  )
]);
const activityMap = {};

activities.forEach(a => {

  if (
    !activityMap[a.taskId]
  ) {

    activityMap[a.taskId] = [];
  }

  activityMap[a.taskId].push(a);
});

const taskMap = {};

tasks.forEach(task => {

  const taskActivities =
    activityMap[task.id] || [];

  const analytics =
    generateTaskAnalytics(
      task,
      taskActivities
    );

  const patterns =
    detectPatterns(
      task,
      analytics
    );

  const insights =
    generateInsights(
      task,
      analytics,
      patterns
    );

  taskMap[task.id] = {

    ...task,

    journey:
      taskActivities.map(
        a => ({

          action:
            a.action,

          from:
            a.previousState
              ?.status,

          to:
            a.newState
              ?.status,

          timestamp:
            a.createdAt
        })
      ),

    analytics,

    patterns,

    insights,

    children: []
  };
});

tasks.forEach(task => {

  if (
    task.parentTaskId &&
    taskMap[
      task.parentTaskId
    ]
  ) {

    taskMap[
      task.parentTaskId
    ].children.push(
      taskMap[task.id]
    );
  }
});

const tree =
  csfs.map(csf => {

    const roots =
      tasks
        .filter(
          t =>
            t.level === 0 &&
            String(t.csfId) ===
            String(csf.id)
        )
        .map(
          t =>
            taskMap[t.id]
        );

    return {

      csfId: csf.id,

      title:
        csf.objective ||
        csf.name,

      children:
        roots
    };
  });

  const hotspots =
  Object.values(taskMap)

    .filter(
      t =>
        t.insights.some(
          i =>
            i.severity ===
            "HIGH"
        )
    )

    .sort(
      (
        a,
        b
      ) =>
        b.insights.length -
        a.insights.length
    )

    .slice(0, 10);

    const healthyTasks =
  Object.values(taskMap)

    .filter(
      t =>
        t.status ===
        "COMPLETED"
    )

    .slice(0, 10);


    const summary = {

  totalTasks:
    tasks.length,

  completedTasks:
    tasks.filter(
      t =>
        t.status ===
        "COMPLETED"
    ).length,

  blockedTasks:
    tasks.filter(
      t =>
        t.status ===
        "BLOCKED"
    ).length,

  negotiationTasks:
    tasks.filter(
      t =>
        t.status ===
        "NEGOTIATION"
    ).length,

  reviewTasks:
    tasks.filter(
      t =>
        t.status ===
        "UNDER_REVIEW"
    ).length,
};
return {

  summary,

  hotspots,

  healthyTasks,

  tree
};}