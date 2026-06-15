// services/riskSignalEngine.service.js

const {
  getCSFCompletionRate,
  calculateProjectProgress,
} = require("./projectprogress.service");

const {
  getProjectDeliveryMetrics,
  getProjectQualityScore,
  getWorkloadBalanceScore,
  getGranularityScore,
} = require("./kpi.service");

const analyticsService = require("./analytics.service");

/* ==================================
   HELPERS
================================== */

const round = (num) =>
  Number(Number(num || 0).toFixed(2));

const average = (arr) =>
  arr.length
    ? arr.reduce((a, b) => a + b, 0) /
      arr.length
    : 0;

const clamp = (num) =>
  Math.max(
    0,
    Math.min(100, num)
  );

const getRiskCategory = (
  score
) => {
  if (score <= 20)
    return "LOW";

  if (score <= 40)
    return "MODERATE";

  if (score <= 60)
    return "HIGH";

  if (score <= 80)
    return "VERY_HIGH";

  return "CRITICAL";
};

/* ==================================
   STRATEGIC RISK
================================== */

exports.calculateStrategicRiskSignals =
async (projectId, token) => {

  const [
    csfData,
    progressData,
    heatmap,
  ] = await Promise.all([
    getCSFCompletionRate(
      projectId,
      token
    ),

    calculateProjectProgress(
      projectId,
      token
    ),

    analyticsService
      .getProjectRiskHeatmap(
        projectId
      ),
  ]);

  const csfCompletionRisk =
    100 -
    Number(
      csfData
        ?.completionRate || 0
    );

  const progressSlippageRisk =
    100 -
    Number(
      progressData
        ?.overallProgress || 0
    );

  const heatmapValues =
    Object.values(
      heatmap || {}
    );

  const heatmapRisk =
    heatmapValues.length
      ? average(
          heatmapValues.map(
            (h) =>
              h.averageRisk || 0
          )
        )
      : 0;

  const score =
    (
      csfCompletionRisk *
      0.40
    ) +
    (
      progressSlippageRisk *
      0.30
    ) +
    (
      heatmapRisk *
      0.30
    );

  return {
    score:
      round(score),

    category:
      getRiskCategory(
        score
      ),

    signals: {
      csfCompletionRisk:
        round(
          csfCompletionRisk
        ),

      progressSlippageRisk:
        round(
          progressSlippageRisk
        ),

      heatmapRisk:
        round(
          heatmapRisk
        ),
    },
  };
};

/* ==================================
   EXECUTION RISK
================================== */

exports.calculateExecutionRiskSignals =
async (projectId) => {

  const [
    delivery,
    quality,
    variance,
    deadlinePanic,
  ] = await Promise.all([

    getProjectDeliveryMetrics(
      projectId
    ),

    getProjectQualityScore(
      projectId
    ),

    analyticsService
      .getProjectTimelineVariance(
        projectId
      ),

    analyticsService
      .getLastMinuteSubmissions(
        projectId
      ),
  ]);

  const deliverableDelayRisk =
    100 -
    Number(
      delivery
        ?.completionRate || 0
    );

  const qualityRisk =
    100 -
    Number(
      quality
        ?.qualityScore || 100
    );

  const onTimeRisk =
    100 -
    Number(
      delivery
        ?.onTimeRate || 0
    );

  const varianceDays =
    variance
      .filter(
        (v) =>
          v?.variance
            ?.varianceDays > 0
      )
      .map(
        (v) =>
          v.variance
            .varianceDays
      );

  const avgVariance =
    average(
      varianceDays
    );

  const scheduleVarianceRisk =
    clamp(
      avgVariance * 5
    );

  const deadlinePanicRisk =
    clamp(
      deadlinePanic.length * 5
    );

  const score =
    (
      scheduleVarianceRisk *
      0.30
    ) +
    (
      deliverableDelayRisk *
      0.25
    ) +
    (
      onTimeRisk *
      0.25
    ) +
    (
      qualityRisk *
      0.10
    ) +
    (
      deadlinePanicRisk *
      0.10
    );

  return {
    score:
      round(score),

    category:
      getRiskCategory(
        score
      ),

    signals: {
      scheduleVarianceRisk:
        round(
          scheduleVarianceRisk
        ),

      deliverableDelayRisk:
        round(
          deliverableDelayRisk
        ),

      onTimeRisk:
        round(
          onTimeRisk
        ),

      qualityRisk:
        round(
          qualityRisk
        ),

      deadlinePanicRisk:
        round(
          deadlinePanicRisk
        ),
    },
  };
};

/* ==================================
   OPERATIONAL RISK
================================== */

exports.calculateOperationalRiskSignals =
async (projectId) => {

  const [
    cascade,
    blockers,
    depths,
    blockedTime,
    workload,
    inactive,
  ] = await Promise.all([

    analyticsService
      .getCascadeRisk(
        projectId
      ),

    analyticsService
      .getCriticalBlockingTasks(
        projectId
      ),

    analyticsService
      .getDependencyDepths(
        projectId
      ),

    analyticsService
      .getTotalBlockedTime(
        projectId
      ),

    getWorkloadBalanceScore(
      projectId
    ),

    analyticsService
      .getInactiveMembers(
        projectId
      ),
  ]);

  const cascadeRisk =
    average(
      cascade.map(
        (c) =>
          c.cascadeRisk || 0
      )
    );

  const blockingRisk =
    clamp(
      blockers.length * 5
    );

  const dependencyDepthRisk =
    clamp(
      average(
        depths.map(
          (d) =>
            d.dependencyDepth ||
            0
        )
      ) * 15
    );

  const blockedTimeRisk =
    clamp(
      blockedTime
        ?.lostDays || 0
    );

  const workloadRisk =
    100 -
    Number(
      workload
        ?.balanceScore ||
        100
    );

  const inactivityRisk =
    clamp(
      inactive.length * 10
    );

  const score =
    (
      cascadeRisk * 0.30
    ) +
    (
      blockingRisk * 0.20
    ) +
    (
      dependencyDepthRisk *
      0.15
    ) +
    (
      blockedTimeRisk *
      0.15
    ) +
    (
      workloadRisk * 0.10
    ) +
    (
      inactivityRisk * 0.10
    );

  return {
    score:
      round(score),

    category:
      getRiskCategory(
        score
      ),

    signals: {
      cascadeRisk:
        round(
          cascadeRisk
        ),

      blockingRisk:
        round(
          blockingRisk
        ),

      dependencyDepthRisk:
        round(
          dependencyDepthRisk
        ),

      blockedTimeRisk:
        round(
          blockedTimeRisk
        ),

      workloadRisk:
        round(
          workloadRisk
        ),

      inactivityRisk:
        round(
          inactivityRisk
        ),
    },
  };
};

/* ==================================
   GOVERNANCE RISK
================================== */

exports.calculateGovernanceRiskSignals =
async (projectId) => {

  const [
    granularity,
    negotiations,
    requirements,
  ] = await Promise.all([

    getGranularityScore(
      projectId
    ),

    analyticsService
      .getNegotiationFrequency(
        projectId
      ),

    analyticsService
      .getMissingRequirementAnalytics(
        projectId
      ),
  ]);

  const granularityRisk =
    100 -
    Number(
      granularity
        ?.granularityScore ||
        100
    );

  const totalNegotiations =
    negotiations.reduce(
      (sum, n) =>
        sum +
        n.negotiations,
      0
    );

  const negotiationRisk =
    clamp(
      totalNegotiations
    );

  const requirementRisk =
    clamp(
      Object.values(
        requirements || {}
      ).reduce(
        (a, b) =>
          a + b,
        0
      )
    );

  const score =
    (
      granularityRisk *
      0.50
    ) +
    (
      negotiationRisk *
      0.25
    ) +
    (
      requirementRisk *
      0.25
    );

  return {
    score:
      round(score),

    category:
      getRiskCategory(
        score
      ),

    signals: {
      granularityRisk:
        round(
          granularityRisk
        ),

      negotiationRisk:
        round(
          negotiationRisk
        ),

      requirementRisk:
        round(
          requirementRisk
        ),
    },
  };
};

/* ==================================
   MASTER RISK DIMENSIONS
================================== */

exports.calculateRiskDimensions =
async (
  projectId,
  token
) => {

  const [
    strategic,
    execution,
    operational,
    governance,
  ] = await Promise.all([

    exports
      .calculateStrategicRiskSignals(
        projectId,
        token
      ),

    exports
      .calculateExecutionRiskSignals(
        projectId
      ),

    exports
      .calculateOperationalRiskSignals(
        projectId
      ),

    exports
      .calculateGovernanceRiskSignals(
        projectId
      ),
  ]);

  return {
    strategic,
    execution,
    operational,
    governance,
  };
};

/* ==================================
   TOP RISK DRIVERS
================================== */

exports.getTopRiskDrivers = (
  dimensions,
  limit = 5
) => {

  const drivers = [];

  Object.entries(
    dimensions || {}
  ).forEach(
    ([dimensionName, dimension]) => {

      Object.entries(
        dimension.signals || {}
      ).forEach(
        ([signalName, value]) => {

          drivers.push({
            dimension:
              dimensionName,

            signal:
              signalName,

            value:
              Number(
                value || 0
              ),
          });
        }
      );
    }
  );

  return drivers
    .sort(
      (a, b) =>
        b.value - a.value
    )
    .slice(0, limit);
};