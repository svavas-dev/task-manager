const {
  calculateRiskDimensions,
} = require(
  "./riskSignalEngine.js"
);

const round = (num) =>
  Number(Number(num).toFixed(2));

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
        dimensions.strategic.score * 0.40
      ) +
      (
        dimensions.execution.score * 0.30
      ) +
      (
        dimensions.operational.score * 0.25
      ) +
      (
        dimensions.governance.score * 0.05
      );

    return {
      overallRisk:
        round(overallRisk),
      dimensions,
    };
  };