const { Task, TaskActivity } = require("../models");
const iamService = require("./iam.service");

const analyticsService =
  require("./analytics.service");
/* ===============================
   🔹 UTIL
=============================== */
const round = (num) => Number(num.toFixed(1));

/* ===============================
   🔹 FILTER USER TASKS
=============================== */
const getUserTasks = (tasks, userId) => {
  return tasks.filter((t) =>
    (t.assigneeIds || []).map(String).includes(String(userId))
  );
};

/* ===============================
   🔹 GROUP BY MONTH
=============================== */
const groupByMonth = (items, dateField) => {
  const groups = {};

  items.forEach((item) => {
    if (!item[dateField]) return;

    const date = new Date(item[dateField]);
    const key = `${date.getFullYear()}-${date.getMonth()}`;

    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  });

  return groups;
};

/* ===============================
   🔹 CORE ACTIVITY FILTER
=============================== */
const getFilteredActivities = (activities, taskIds) => {
  return activities.filter((a) => taskIds.includes(a.taskId));
};

/* ===============================
   🔹 NEW: WORKLOAD CALCULATION
=============================== */
const calculateWorkload = (userTasks) => {
  const totalAssigned = userTasks.length;

  const completed = userTasks.filter(
    (t) => t.status === "COMPLETED"
  ).length;

  const inProgress = userTasks.filter(
    (t) => t.status === "IN_PROGRESS"
  ).length;

  const blocked = userTasks.filter(
    (t) => t.status === "BLOCKED"
  ).length;

  const underReview = userTasks.filter(
    (t) => t.status === "UNDER_REVIEW"
  ).length;

  const assigned = userTasks.filter(
    (t) => t.status === "ASSIGNED"
  ).length;

  return {
    totalAssigned,
    completed,
    inProgress,
    blocked,
    underReview,
    assigned,
  };
};

/* ===============================
   🔹 KPI CALCULATION
=============================== */
const calculateKPIs = (userTasks, activities) => {
  const isReview = (a) =>
    a.newState?.status === "UNDER_REVIEW";

  const isRework = (a) =>
    a.previousState?.status === "UNDER_REVIEW" &&
    a.newState?.status === "IN_PROGRESS";

  const reviewedTaskIds = new Set(
    activities.filter(isReview).map((a) => a.taskId)
  );

  const reworkEvents = activities.filter(isRework);

  const tasksWithRework = new Set(
    reworkEvents.map((a) => a.taskId)
  );

  const totalReviewed = reviewedTaskIds.size;

  const completedTasks = userTasks.filter(
    (t) => t.status === "COMPLETED"
  );

  const firstPassApproved = completedTasks.filter(
    (t) =>
      reviewedTaskIds.has(t.id) &&
      !tasksWithRework.has(t.id)
  ).length;

  const fta =
    totalReviewed > 0
      ? round((firstPassApproved / totalReviewed) * 100)
      : 0;

  const reworkRate =
    totalReviewed > 0
      ? round((reworkEvents.length / totalReviewed) * 100)
      : 0;

  const qualityScore =
    totalReviewed > 0
      ? round(100 - (reworkEvents.length / totalReviewed) * 100)
      : 0;

  const completionRate =
    userTasks.length > 0
      ? round((completedTasks.length / userTasks.length) * 100)
      : 0;

  const onTimeCompleted = completedTasks.filter((t) => {
    if (!t.deadline || !t.updatedAt) return false;
    return new Date(t.updatedAt) <= new Date(t.deadline);
  }).length;

  const onTimeRate =
    completedTasks.length > 0
      ? round((onTimeCompleted / completedTasks.length) * 100)
      : 0;

  const reliabilityScore = round(
    0.6 * completionRate + 0.4 * onTimeRate
  );

  return {
    completedTasks,
    totalReviewed,
    reworkEvents,
    metrics: {
      qualityScore,
      fta,
      reworkRate,
      completionRate,
      onTimeRate,
      reliabilityScore,
    },
  };
};

/* ===============================
   🔹 PERFORMANCE TREND
=============================== */
const calculatePerformanceTrend = (tasks) => {
  const grouped = groupByMonth(tasks, "createdAt");

  const trend = [];

  Object.entries(grouped).forEach(([month, monthTasks]) => {
    const completed = monthTasks.filter(
      (t) => t.status === "COMPLETED"
    );

    const completionRate =
      monthTasks.length > 0
        ? (completed.length / monthTasks.length) * 100
        : 0;

    const onTimeCompleted = completed.filter((t) => {
      if (!t.deadline || !t.updatedAt) return false;
      return new Date(t.updatedAt) <= new Date(t.deadline);
    });

    const onTimeRate =
      completed.length > 0
        ? (onTimeCompleted.length / completed.length) * 100
        : 0;

    trend.push({
      month,
      completionRate: round(completionRate),
      onTimeRate: round(onTimeRate),
    });
  });

  return trend.sort((a, b) => a.month.localeCompare(b.month));
};

/* ===============================
   🔹 QUALITY TREND
=============================== */
const calculateQualityTrend = (tasks, activities) => {
  const grouped = groupByMonth(tasks, "createdAt");

  const trend = [];

  Object.entries(grouped).forEach(([month, monthTasks]) => {
    const taskIds = monthTasks.map((t) => t.id);

    const monthActivities = activities.filter((a) =>
      taskIds.includes(a.taskId)
    );

    const reviewed = new Set(
      monthActivities
        .filter((a) => a.newState?.status === "UNDER_REVIEW")
        .map((a) => a.taskId)
    );

    const reworkEvents = monthActivities.filter(
      (a) =>
        a.previousState?.status === "UNDER_REVIEW" &&
        a.newState?.status === "IN_PROGRESS"
    );

    const totalReviewed = reviewed.size;

    const reworkRate =
      totalReviewed > 0
        ? (reworkEvents.length / totalReviewed) * 100
        : 0;

    const qualityScore =
      totalReviewed > 0
        ? 100 - (reworkEvents.length / totalReviewed) * 100
        : 0;

    trend.push({
      month,
      qualityScore: round(qualityScore),
      reworkRate: round(reworkRate),
    });
  });

  return trend.sort((a, b) => a.month.localeCompare(b.month));
};

/* ===============================
   🔹 MAIN SERVICE
=============================== */
exports.getUserKPIs = async (projectId, userId, token) => {
  const [tasks, activities] = await Promise.all([
    Task.findAll({ where: { projectId }, raw: true }),
    TaskActivity.findAll({ where: { projectId }, raw: true }),
  ]);

  const userTasks = getUserTasks(tasks, userId);
  const taskIds = userTasks.map((t) => t.id);
  const filteredActivities = getFilteredActivities(activities, taskIds);

  const kpiData = calculateKPIs(userTasks, filteredActivities);

  const performanceTrend = calculatePerformanceTrend(userTasks);
  const qualityTrend = calculateQualityTrend(
    userTasks,
    filteredActivities
  );

  /* ✅ NEW */
  const workload = calculateWorkload(userTasks);

  let userInfo = null;

  try {
    const users = await iamService.getUsersByIds([userId], token);
    userInfo = users[0] || null;
  } catch (err) {
    console.error("IAM fetch failed:", err.message);
  }

  return {
    user: {
      id: userId,
      name: userInfo?.name || null,
      email: userInfo?.email || null,
    },

    summary: {
      totalTasks: userTasks.length,
      totalCompleted: kpiData.completedTasks.length,
      totalReviewed: kpiData.totalReviewed,
      reworkEvents: kpiData.reworkEvents.length,
    },

    metrics: kpiData.metrics,

    /* ✅ NEW */
    workload,

    trends: {
      performance: performanceTrend,
      quality: qualityTrend,
    },
  };
};


exports.getProjectRiskScore =
  async (projectId) => {

    const heatmap =
      await analyticsService
        .getProjectRiskHeatmap(
          projectId
        );

    const values =
      Object.values(heatmap);

    if (!values.length) {

      return {
        riskScore: 0,
        riskLevel: "LOW"
      };
    }

    const avgRisk =
      values.reduce(
        (sum, item) =>
          sum +
          item.averageRisk,
        0
      ) / values.length;

    const riskScore =
      Number(
        avgRisk.toFixed(2)
      );

    let riskLevel =
      "LOW";

    if (riskScore > 80)
      riskLevel =
        "CRITICAL";
    else if (
      riskScore > 60
    )
      riskLevel =
        "HIGH";
    else if (
      riskScore > 40
    )
      riskLevel =
        "ELEVATED";
    else if (
      riskScore > 20
    )
      riskLevel =
        "MODERATE";

    return {
      riskScore,
      riskLevel
    };
  };

exports.getWorkloadBalanceScore =
  async (projectId) => {

    const distribution =
      await analyticsService
        .getWorkloadDistribution(
          projectId
        );

    const values =
      Object.values(
        distribution
      );

    if (
      values.length <= 1
    ) {

      return {
        balanceScore: 100
      };
    }

    const avg =
      values.reduce(
        (a, b) => a + b,
        0
      ) / values.length;

    const variance =
      values.reduce(
        (sum, val) =>
          sum +
          Math.pow(
            val - avg,
            2
          ),
        0
      ) / values.length;

    const stdDev =
      Math.sqrt(
        variance
      );

    const score =
      Math.max(
        0,
        100 -
          stdDev * 10
      );

    return {
      balanceScore:
        Number(
          score.toFixed(2)
        )
    };
  };


exports.getGranularityScore =
  async (projectId) => {

    const granularity =
      await analyticsService
        .getOutcomeGranularity(
          projectId
        );

    if (
      !granularity.length
    ) {

      return {
        granularityScore:
          100
      };
    }

    const total =
      granularity.reduce(
        (sum, item) => {

          if (
            item.category ===
            "NORMAL"
          ) {
            return sum + 100;
          }

          if (
            item.category ===
            "OVER_FRAGMENTED"
          ) {
            return sum + 70;
          }

          return sum + 40;
        },
        0
      );

    return {
      granularityScore:
        Number(
          (
            total /
            granularity.length
          ).toFixed(2)
        )
    };
  };


  exports.getProjectDeliveryMetrics =
  async (projectId) => {

    const tasks =
      await Task.findAll({
        where: {
          projectId
        },
        raw: true
      });

    const total =
      tasks.length;

    const completed =
      tasks.filter(
        t =>
          t.status ===
          "COMPLETED"
      );

    const completionRate =
      total
        ? (
            completed.length /
            total
          ) *
          100
        : 0;

    const onTime =
      completed.filter(
        t =>
          t.deadline &&
          t.updatedAt &&
          new Date(
            t.updatedAt
          ) <=
            new Date(
              t.deadline
            )
      );

    const onTimeRate =
      completed.length
        ? (
            onTime.length /
            completed.length
          ) *
          100
        : 0;

    return {
      completionRate:
        Number(
          completionRate.toFixed(
            2
          )
        ),

      onTimeRate:
        Number(
          onTimeRate.toFixed(
            2
          )
        )
    };
  };

  exports.getProjectQualityScore =
  async (projectId) => {

    const activities =
      await TaskActivity.findAll({
        where: { projectId },
        raw: true
      });

    const reviewedTaskIds =
      new Set(
        activities
          .filter(
            a =>
              a.newState?.status ===
              "UNDER_REVIEW"
          )
          .map(a => a.taskId)
      );

    const reworkEvents =
      activities.filter(
        a =>
          a.previousState?.status ===
            "UNDER_REVIEW" &&
          a.newState?.status ===
            "IN_PROGRESS"
      );

    const totalReviewed =
      reviewedTaskIds.size;

    const reworkRate =
      totalReviewed > 0
        ? (
            reworkEvents.length /
            totalReviewed
          ) * 100
        : 0;

    const qualityScore =
      totalReviewed > 0
        ? 100 - reworkRate
        : 100;

    return {
      totalReviewed,
      reworkEvents:
        reworkEvents.length,

      reworkRate:
        Number(
          reworkRate.toFixed(2)
        ),

      qualityScore:
        Number(
          qualityScore.toFixed(2)
        )
    };
  };