const {
  calculateRiskDimensions,
  getTopRiskDrivers,
} = require(
  "./riskSignalEngine"
);

const round = (num) =>
  Number(
    Number(num || 0).toFixed(2)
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

exports.calculateProjectRisk =
  async (
    projectId,
    token
  ) => {

    const dimensions =
      await calculateRiskDimensions(
        projectId,
        token
      );

    const overallRisk =
      (
        dimensions.strategic.score *
        0.40
      ) +
      (
        dimensions.execution.score *
        0.30
      ) +
      (
        dimensions.operational.score *
        0.25
      ) +
      (
        dimensions.governance.score *
        0.05
      );

    const roundedRisk =
      round(
        overallRisk
      );

    return {

      overallRisk:
        roundedRisk,

      category:
        getRiskCategory(
          roundedRisk
        ),

      dimensions,

      topRiskDrivers:
        getTopRiskDrivers(
          dimensions
        ),
    };
  };