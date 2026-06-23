// routes/analytics.route.js
console.log("🔥 ANALYTICS ROUTE FILE LOADED");
const express = require("express");

const router = express.Router();

const analyticsController = require(  "../controller/analytics.controller"
);
const executionJourneyController =
  require(
    "../controller/executionJourney.controller"
  );
const authMiddleware = require(
  "../middleware/auth.middleware"
);

const projectHealthController =
  require("../controller/projectHealth.controller");

const projectRiskController =
  require("../controller/projectRisk.controller");


/* =====================================================
   APPLY AUTH
===================================================== */

router.use(authMiddleware);

/* =====================================================
   1️⃣ WORKFLOW HEALTH
===================================================== */

// Task state distribution
router.get(
  "/:projectId/workflow/state-distribution",
  analyticsController.getTaskStateDistribution
);

// Workflow funnel
router.get(
  "/:projectId/workflow/funnel",
  analyticsController.getWorkflowFunnel
);

// Execution efficiency
router.get(
  "/:projectId/workflow/execution-efficiency",
  analyticsController.getExecutionEfficiency
);

/* =====================================================
   2️⃣ BLOCKER ANALYTICS
===================================================== */

// Blocker type distribution
router.get(
  "/:projectId/blockers/distribution",
  analyticsController.getBlockerTypeDistribution
);

// Avg blocker resolution time
router.get(
  "/:projectId/blockers/resolution-time",
  analyticsController.getAverageBlockResolutionTime
);

// Critical blocking tasks
router.get(
  "/:projectId/blockers/critical",
  analyticsController.getCriticalBlockingTasks
);

// Missing requirement analytics
router.get(
  "/:projectId/blockers/missing-requirements",
  analyticsController.getMissingRequirementAnalytics
);

/* =====================================================
   3️⃣ TEAM PERFORMANCE
===================================================== */

// Avg acceptance speed
router.get(
  "/:projectId/team/acceptance-speed",
  analyticsController.getAverageAcceptanceTime
);

// Avg work start delay
router.get(
  "/:projectId/team/start-delay",
  analyticsController.getAverageStartDelay
);

// Rework rate
router.get(
  "/:projectId/team/rework-rate",
  analyticsController.getReworkRate
);

// Negotiation frequency
router.get(
  "/:projectId/team/negotiations",
  analyticsController.getNegotiationFrequency
);

/* =====================================================
   4️⃣ RISK ANALYTICS
===================================================== */

// Project risk heatmap
router.get(
  "/:projectId/risk/heatmap",
  analyticsController.getProjectRiskHeatmap
);

/* =====================================================
   5️⃣ DEPENDENCY ANALYTICS
===================================================== */

// Dependency chain depth
router.get(
  "/:projectId/dependencies/depth",
  analyticsController.getDependencyDepths
);

// Cascade risk
router.get(
  "/:projectId/dependencies/cascade-risk",
  analyticsController.getCascadeRisk
);

/* =====================================================
   6️⃣ TIMELINE ANALYTICS
===================================================== */

// Timeline variance
router.get(
  "/:projectId/timeline/variance",
  analyticsController.getProjectTimelineVariance
);

// Total blocked time
router.get(
  "/:projectId/timeline/blocked-time",
  analyticsController.getTotalBlockedTime
);

/* =====================================================
   7️⃣ SUBTASK ANALYTICS
===================================================== */

// Outcome completion accuracy
router.get(
  "/subtasks/:parentTaskId/completion-accuracy",
  analyticsController.getOutcomeCompletionAccuracy
);

// Outcome granularity
router.get(
  "/:projectId/subtasks/granularity",
  analyticsController.getOutcomeGranularity
);

/* =====================================================
   8️⃣ STUDENT PROJECT ANALYTICS
===================================================== */

// Workload distribution
router.get(
  "/:projectId/student/workload",
  analyticsController.getWorkloadDistribution
);

// Ghost contributors
router.get(
  "/:projectId/student/ghost-contributors",
  analyticsController.getInactiveMembers
);

// Last minute submissions
router.get(
  "/:projectId/student/last-minute-submissions",
  analyticsController.getLastMinuteSubmissions
);

/* =====================================================
   9️⃣ MASTER DASHBOARD
===================================================== */

// Full analytics dashboard
router.get(
  "/:projectId/dashboard",
  analyticsController.getFullProjectAnalytics
);

router.get(
  "/:projectId/project-risk",
  projectRiskController.getProjectRisk
);

router.get(
  "/:projectId/project-health",
  projectHealthController.getProjectHealth
);
/* =====================================================
   🔟 EXECUTION JOURNEY TREE
===================================================== */

router.get(
  "/:projectId/execution-journey",
  executionJourneyController
    .getExecutionJourney
);
module.exports = router;