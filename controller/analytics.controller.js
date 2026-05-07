// controllers/analytics.controller.js

const analyticsService = require("../service/analytics.service");

/* =====================================================
   HELPERS
===================================================== */

const sendSuccess = (
  res,
  message,
  data
) => {

  return res.status(200).json({
    success: true,
    message,
    data,
  });
};

const sendError = (
  res,
  err
) => {

  console.error(
    "ANALYTICS CONTROLLER ERROR:",
    err.message
  );

  return res.status(500).json({
    success: false,
    message:
      err.message ||
      "Analytics fetch failed",
  });
};

/* =====================================================
   1️⃣ WORKFLOW HEALTH
===================================================== */

exports.getTaskStateDistribution =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getTaskStateDistribution(
          projectId
        );

      return sendSuccess(
        res,
        "Task state distribution fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getWorkflowFunnel =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getWorkflowFunnel(
          projectId
        );

      return sendSuccess(
        res,
        "Workflow funnel fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getExecutionEfficiency =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getExecutionEfficiency(
          projectId
        );

      return sendSuccess(
        res,
        "Execution efficiency fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

/* =====================================================
   2️⃣ BLOCKER ANALYTICS
===================================================== */

exports.getBlockerTypeDistribution =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getBlockerTypeDistribution(
          projectId
        );

      return sendSuccess(
        res,
        "Blocker type distribution fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getAverageBlockResolutionTime =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getAverageBlockResolutionTime(
          projectId
        );

      return sendSuccess(
        res,
        "Average blocker resolution time fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getCriticalBlockingTasks =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getCriticalBlockingTasks(
          projectId
        );

      return sendSuccess(
        res,
        "Critical blocking tasks fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getMissingRequirementAnalytics =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getMissingRequirementAnalytics(
          projectId
        );

      return sendSuccess(
        res,
        "Missing requirement analytics fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

/* =====================================================
   3️⃣ TEAM PERFORMANCE
===================================================== */

exports.getAverageAcceptanceTime =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getAverageAcceptanceTime(
          projectId
        );

      return sendSuccess(
        res,
        "Acceptance analytics fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getAverageStartDelay =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getAverageStartDelay(
          projectId
        );

      return sendSuccess(
        res,
        "Start delay analytics fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getReworkRate =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getReworkRate(
          projectId
        );

      return sendSuccess(
        res,
        "Rework analytics fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getNegotiationFrequency =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getNegotiationFrequency(
          projectId
        );

      return sendSuccess(
        res,
        "Negotiation analytics fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

/* =====================================================
   4️⃣ RISK ANALYTICS
===================================================== */

exports.getProjectRiskHeatmap =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getProjectRiskHeatmap(
          projectId
        );

      return sendSuccess(
        res,
        "Project risk heatmap fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

/* =====================================================
   5️⃣ DEPENDENCY ANALYTICS
===================================================== */

exports.getDependencyDepths =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getDependencyDepths(
          projectId
        );

      return sendSuccess(
        res,
        "Dependency depths fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getCascadeRisk =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getCascadeRisk(
          projectId
        );

      return sendSuccess(
        res,
        "Cascade risk analytics fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

/* =====================================================
   6️⃣ TIMELINE ANALYTICS
===================================================== */

exports.getProjectTimelineVariance =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getProjectTimelineVariance(
          projectId
        );

      return sendSuccess(
        res,
        "Timeline variance analytics fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getTotalBlockedTime =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getTotalBlockedTime(
          projectId
        );

      return sendSuccess(
        res,
        "Blocked time analytics fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

/* =====================================================
   7️⃣ SUBTASK ANALYTICS
===================================================== */

exports.getOutcomeCompletionAccuracy =
  async (req, res) => {

    try {

      const { parentTaskId } =
        req.params;

      const data =
        await analyticsService.getOutcomeCompletionAccuracy(
          parentTaskId
        );

      return sendSuccess(
        res,
        "Outcome completion accuracy fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getOutcomeGranularity =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getOutcomeGranularity(
          projectId
        );

      return sendSuccess(
        res,
        "Outcome granularity analytics fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

/* =====================================================
   8️⃣ STUDENT PROJECT ANALYTICS
===================================================== */

exports.getWorkloadDistribution =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getWorkloadDistribution(
          projectId
        );

      return sendSuccess(
        res,
        "Workload distribution fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getInactiveMembers =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getInactiveMembers(
          projectId
        );

      return sendSuccess(
        res,
        "Inactive members fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

exports.getLastMinuteSubmissions =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getLastMinuteSubmissions(
          projectId
        );

      return sendSuccess(
        res,
        "Last minute submissions fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };

/* =====================================================
   9️⃣ MASTER DASHBOARD
===================================================== */

exports.getFullProjectAnalytics =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const data =
        await analyticsService.getFullProjectAnalytics(
          projectId
        );

      return sendSuccess(
        res,
        "Full project analytics fetched",
        data
      );

    } catch (err) {
      return sendError(res, err);
    }
  };