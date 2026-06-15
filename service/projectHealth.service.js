// services/projectHealth.service.js

const {
  getCSFCompletionRate,
} = require("./projectprogress.service");

const {
  getProjectRiskScore,
  getWorkloadBalanceScore,
  getGranularityScore,
  getProjectDeliveryMetrics,
  getProjectQualityScore,
} = require("./kpi.service");


const {
  calculateHealthImpacts,
} = require(
  "./projectHealthImpact.service"
);

/* ==================================
   HELPERS
================================== */

const round = (num) =>
  Number(Number(num || 0).toFixed(2));

const getHealthStatus = (score) => {
  if (score >= 90) return "EXCELLENT";
  if (score >= 80) return "HEALTHY";
  if (score >= 70) return "STABLE";
  if (score >= 60) return "ATTENTION_NEEDED";
  if (score >= 40) return "AT_RISK";
  return "CRITICAL";
};

/* ==================================
   MAIN SERVICE
================================== */

exports.calculateProjectHealth = async (
  projectId,
  token
) => {
  try {
    if (!projectId) {
      throw new Error(
        "Project ID is required"
      );
    }

    /* ==============================
       FETCH ALL METRICS
    ============================== */

    const [
      csfData,
      deliveryData,
      qualityData,
      riskData,
      workloadData,
      granularityData,
    ] = await Promise.all([

      getCSFCompletionRate(
        projectId,
        token
      ),

      getProjectDeliveryMetrics(
        projectId
      ),

      getProjectQualityScore(
        projectId
      ),

      getProjectRiskScore(
        projectId
      ),

      getWorkloadBalanceScore(
        projectId
      ),

      getGranularityScore(
        projectId
      ),
    ]);

    /* ==============================
       STRATEGIC EXECUTION
    ============================== */

    const csfCompletion =
      Number(
        csfData?.completionRate || 0
      );

    const subKraCompletion =
      Number(
        deliveryData?.completionRate || 0
      );

    const strategicExecution =
      (
        (csfCompletion * 25) +
        (subKraCompletion * 15)
      ) / 40;

    /* ==============================
       DELIVERY PERFORMANCE
    ============================== */

    const deliverableCompletion =
      Number(
        deliveryData?.completionRate || 0
      );

    const qualityScore =
      Number(
        qualityData?.qualityScore || 100
      );

    const onTimeDelivery =
      Number(
        deliveryData?.onTimeRate || 0
      );

    const deliveryPerformance =
      (
        (deliverableCompletion * 10) +
        (qualityScore * 10) +
        (onTimeDelivery * 10)
      ) / 30;

    /* ==============================
       OPERATIONAL HEALTH
    ============================== */

    const riskScore =
      Number(
        riskData?.riskScore || 0
      );

    const riskHealth =
      Math.max(
        0,
        100 - riskScore
      );

    const workloadBalance =
      Number(
        workloadData?.balanceScore || 0
      );

    // Placeholder until implemented
    const collaborationScore = 100;

    const operationalHealth =
      (
        (riskHealth * 10) +
        (workloadBalance * 5) +
        (collaborationScore * 5)
      ) / 20;

    /* ==============================
       GOVERNANCE
    ============================== */

    // Placeholder until implemented
    const documentationScore = 100;

    const granularityScore =
      Number(
        granularityData?.granularityScore || 100
      );

    const governance =
      (
        (documentationScore * 6) +
        (granularityScore * 4)
      ) / 10;

    /* ==============================
       FINAL HEALTH SCORE
    ============================== */

    const overallHealth =
      (
        strategicExecution * 0.40
      ) +
      (
        deliveryPerformance * 0.30
      ) +
      (
        operationalHealth * 0.20
      ) +
      (
        governance * 0.10
      );

    const roundedHealth =
      round(overallHealth);

      /* ==============================
   IMPACT ANALYSIS
============================== */

const impactAnalysis =
  calculateHealthImpacts({
    metrics: {

      csfCompletion,

      subKraCompletion,

      deliverableCompletion,

      qualityScore,

      onTimeDelivery,

      riskHealth,

      workloadBalance,

      collaborationScore,

      documentationScore,

      granularityScore,
    },
  });
    return {
      overallHealth:
        roundedHealth,

      status:
        getHealthStatus(
          roundedHealth
        ),
impacts:
  impactAnalysis,
      pillars: {

        strategicExecution:
          round(
            strategicExecution
          ),

        deliveryPerformance:
          round(
            deliveryPerformance
          ),

        operationalHealth:
          round(
            operationalHealth
          ),

        governance:
          round(
            governance
          ),
      },

      metrics: {

        csfCompletion:
          round(
            csfCompletion
          ),

        subKraCompletion:
          round(
            subKraCompletion
          ),

        deliverableCompletion:
          round(
            deliverableCompletion
          ),

        qualityScore:
          round(
            qualityScore
          ),

        onTimeDelivery:
          round(
            onTimeDelivery
          ),

        riskScore:
          round(
            riskScore
          ),

        riskHealth:
          round(
            riskHealth
          ),

        workloadBalance:
          round(
            workloadBalance
          ),

        collaborationScore:
          round(
            collaborationScore
          ),

        documentationScore:
          round(
            documentationScore
          ),

        granularityScore:
          round(
            granularityScore
          ),
      },

      rawData: {
        csfs: {
          total:
            csfData?.totalCsfs || 0,

          completed:
            csfData?.completedCsfs || 0,
        },

        quality: {
          totalReviewed:
            qualityData?.totalReviewed || 0,

          reworkEvents:
            qualityData?.reworkEvents || 0,

          reworkRate:
            qualityData?.reworkRate || 0,
        },
      },

      metadata: {
        calculatedAt:
          new Date(),

        framework:
          "PROJECT_HEALTH_V1_NO_BUDGET",

        version: "1.1",
      },
    };
  } catch (error) {

    console.error(
      "PROJECT HEALTH ERROR:",
      error
    );

    throw error;
  }
};