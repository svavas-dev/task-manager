// services/projectHealthImpact.service.js

const round = (num) =>
  Number(Number(num || 0).toFixed(2));

/* ==================================
   HEALTH METRIC WEIGHTS
================================== */

const HEALTH_METRIC_WEIGHTS = {

  csfCompletion: 25,

  subKraCompletion: 15,

  deliverableCompletion: 10,

  qualityScore: 10,

  onTimeDelivery: 10,

  riskHealth: 10,

  workloadBalance: 5,

  collaborationScore: 5,

  documentationScore: 6,

  granularityScore: 4,
};

/* ==================================
   DISPLAY LABELS
================================== */

const METRIC_LABELS = {

  csfCompletion:
    "CSF Completion",

  subKraCompletion:
    "Sub-KRA Completion",

  deliverableCompletion:
    "Deliverable Completion",

  qualityScore:
    "Quality Score",

  onTimeDelivery:
    "On-Time Delivery",

  riskHealth:
    "Risk Health",

  workloadBalance:
    "Workload Balance",

  collaborationScore:
    "Collaboration Score",

  documentationScore:
    "Documentation Score",

  granularityScore:
    "Granularity Score",
};

/* ==================================
   NEGATIVE IMPACT
================================== */

const calculateMetricImpact = (
  metric,
  score
) => {

  const safeScore =
    Number(score || 0);

  const weight =
    HEALTH_METRIC_WEIGHTS[
      metric
    ] || 0;

  const deficit =
    Math.max(
      0,
      100 - safeScore
    );

  const impact =
    (
      deficit / 100
    ) *
    weight *
    100;

  return {

    metric,

    label:
      METRIC_LABELS[
        metric
      ] || metric,

    score:
      round(
        safeScore
      ),

    weight,

    deficit:
      round(
        deficit
      ),

    impact:
      round(
        impact
      ),
    };
};

/* ==================================
   POSITIVE CONTRIBUTION
================================== */

const calculatePositiveContribution =
(
  metric,
  score
) => {

  const safeScore =
    Number(score || 0);

  const weight =
    HEALTH_METRIC_WEIGHTS[
      metric
    ] || 0;

  const contribution =
    (
      safeScore / 100
    ) * weight;

  return {

    metric,

    label:
      METRIC_LABELS[
        metric
      ] || metric,

    score:
      round(
        safeScore
      ),

    weight,

    contribution:
      round(
        contribution
      ),
  };
};

/* ==================================
   MAIN
================================== */

exports.calculateHealthImpacts =
(
  healthData
) => {

  const metrics =
    healthData?.metrics || {};

  /* ==============================
     NEGATIVE CONTRIBUTORS
  ============================== */

  const allNegativeImpacts =
    Object.keys(
      HEALTH_METRIC_WEIGHTS
    )
      .map(
        (metric) =>
          calculateMetricImpact(
            metric,
            metrics[
              metric
            ]
          )
      )
      .sort(
        (a, b) =>
          b.impact -
          a.impact
      );

  /* ==============================
     POSITIVE CONTRIBUTORS
  ============================== */

  const allPositiveContributions =
    Object.keys(
      HEALTH_METRIC_WEIGHTS
    )
      .map(
        (metric) =>
          calculatePositiveContribution(
            metric,
            metrics[
              metric
            ]
          )
      )
      .sort(
        (a, b) =>
          b.contribution -
          a.contribution
      );

  /* ==============================
     FILTERED TOP CONTRIBUTORS
  ============================== */

  const topNegativeContributors =
    allNegativeImpacts
      .filter(
        metric =>
          metric.score < 85
      )
      .slice(0, 5);

  const topPositiveContributors =
    allPositiveContributions
      .filter(
        metric =>
          metric.score >= 85
      )
      .slice(0, 5);

  /* ==============================
     SUMMARY
  ============================== */

  const weakestMetric =
    allNegativeImpacts[0] ||
    null;

  const strongestMetric =
    allPositiveContributions[0] ||
    null;

  return {

    summary: {

      strongestMetric,

      weakestMetric,
    },

    topPositiveContributors,

    topNegativeContributors,

    allPositiveContributions,

    allNegativeImpacts,
  };
};