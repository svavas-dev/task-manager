const express = require("express");
const router = express.Router();

const multer = require("multer");

const authMiddleware = require("../middleware/auth.middleware");
const taskController = require("../controller/task.controller");
const misc = require("../controller/misc.controller");

const upload = multer({ dest: "uploads/" });

const taskActivityController = require("../controller/taskActivity.controller");
const projectProgressController = require("../controller/projectProgress.controller");
const kpicontroller = require("../controller/kpi.controller");


// =====================================================
// CREATE TASK
// =====================================================

router.post(
  "/",
  authMiddleware,
  taskController.createTask
);


// =====================================================
// KPI — PIS ONLY
// =====================================================

router.get(
  "/kpi/project/:projectId/users/:userId/performance",
  authMiddleware,
  kpicontroller.getUserKPIs
);


// =====================================================
// PIS TASK LIST ROUTES
// =====================================================

router.get(
  "/project/:projectId/all",
  authMiddleware,
  taskController.getAllTasks
);

router.get(
  "/project/:projectId/my",
  authMiddleware,
  taskController.getMyTasks
);

router.get(
  "/project/:projectId/status/:status",
  authMiddleware,
  taskController.getTasksByStatus
);


// =====================================================
// PERSONAL TASKS
// Works for both PIS + EVENT
// =====================================================

router.get(
  "/my",
  authMiddleware,
  taskController.getMypersonalTasks
);


// =====================================================
// EVENT / TEAM TASK LIST ROUTES
// =====================================================

router.get(
  "/event/team/:teamId/all",
  authMiddleware,
  taskController.getAllTasks
);

router.get(
  "/event/team/:teamId/my",
  authMiddleware,
  taskController.getMyTasks
);

router.get(
  "/event/team/:teamId/status/:status",
  authMiddleware,
  taskController.getTasksByStatus
);


// =====================================================
// TASK DETAIL & NESTED ROUTES
// These work for both PIS + EVENT
// =====================================================

router.get(
  "/detail/:taskId",
  authMiddleware,
  taskController.getTaskDetail
);

router.post(
  "/:taskId/action",
  authMiddleware,
  upload.array("attachments"),
  taskController.performTaskAction
);

router.post(
  "/:taskId/outcomes/:index/convert",
  authMiddleware,
  taskController.convertOutcomeToSubtask
);

router.get(
  "/:taskId/subtasks",
  authMiddleware,
  taskController.getSubtasks
);

router.get(
  "/:taskId/outcomes/status",
  authMiddleware,
  taskController.getOutcomeStatus
);


// =====================================================
// ATTACHMENTS
// =====================================================

router.post(
  "/:taskId/attachments",
  authMiddleware,
  upload.single("file"),
  misc.uploadAttachment
);

router.get(
  "/:taskId/attachments",
  authMiddleware,
  misc.getAttachments
);

router.get(
  "/:taskId/attachments/:fileId/download",
  authMiddleware,
  misc.downloadAttachment
);

router.delete(
  "/:taskId/attachments/:fileId",
  authMiddleware,
  misc.deleteAttachment
);


// =====================================================
// SUBMISSION DOWNLOAD
// =====================================================

router.get(
  "/:taskId/submissions/:submissionId/download",
  authMiddleware,
  misc.downloadSubmission
);


// =====================================================
// COMMENTS
// =====================================================

router.post(
  "/:taskId/comments",
  authMiddleware,
  misc.addComment
);

router.get(
  "/:taskId/comments",
  authMiddleware,
  misc.getComments
);


// =====================================================
// SUBMISSIONS
// =====================================================

router.get(
  "/:taskId/submissions",
  authMiddleware,
  taskController.getTaskSubmissions
);

router.get(
  "/:taskId/submissions/:submissionId",
  authMiddleware,
  taskController.getSingleSubmission
);


// =====================================================
// HISTORY
// =====================================================

router.get(
  "/:taskId/history",
  authMiddleware,
  misc.getTaskHistory
);


// =====================================================
// PIS ANALYTICS
// =====================================================

router.get(
  "/projects/:projectId/task-trend",
  authMiddleware,
  taskController.getProjectTaskTrend
);


// =====================================================
// PIS UPCOMING MILESTONES
// =====================================================

router.get(
  "/upcoming/:projectId",
  authMiddleware,
  taskController.getUpcomingMilestones
);


// =====================================================
// EVENT / TEAM UPCOMING MILESTONES
// =====================================================

router.get(
  "/event/team/:teamId/upcoming",
  authMiddleware,
  taskController.getUpcomingMilestones
);


// =====================================================
// TASK ACTIVITY
// Works for both PIS + EVENT
// =====================================================

router.get(
  "/:id/activity",
  authMiddleware,
  taskActivityController.getTaskActivity
);


// =====================================================
// REJECTIONS / NEGOTIATIONS
// =====================================================

router.get(
  "/:taskId/rejections",
  authMiddleware,
  misc.getRejections
);

router.get(
  "/:taskId/negotiations",
  authMiddleware,
  misc.getNegotiations
);


// =====================================================
// EDIT TASK
// Works for both PIS + EVENT
// =====================================================

router.put(
  "/:taskId",
  authMiddleware,
  taskController.editTask
);


// =====================================================
// TASK VERSIONS
// Works for both PIS + EVENT
// =====================================================

router.get(
  "/:taskId/versions",
  authMiddleware,
  taskController.getTaskVersions
);


// =====================================================
// PIS TASK DROPDOWN
// =====================================================

router.get(
  "/project/:projectId/dropdown",
  authMiddleware,
  taskController.getTaskDropdown
);


// =====================================================
// EVENT / TEAM TASK DROPDOWN
// =====================================================

router.get(
  "/event/team/:teamId/dropdown",
  authMiddleware,
  taskController.getTaskDropdown
);


// =====================================================
// PIS BLOCKER QUEUE
// =====================================================

router.get(
  "/project/:projectId/blockers/pending",
  authMiddleware,
  taskController.getPendingBlockers
);

router.get(
  "/project/:projectId/blockers/active",
  authMiddleware,
  taskController.getActiveBlockedTasks
);

router.get(
  "/project/:projectId/blockers/summary",
  authMiddleware,
  taskController.getBlockerSummary
);


// =====================================================
// EVENT / TEAM BLOCKER QUEUE
// =====================================================

router.get(
  "/event/team/:teamId/blockers/pending",
  authMiddleware,
  taskController.getPendingBlockers
);

router.get(
  "/event/team/:teamId/blockers/active",
  authMiddleware,
  taskController.getActiveBlockedTasks
);

router.get(
  "/event/team/:teamId/blockers/summary",
  authMiddleware,
  taskController.getBlockerSummary
);


// =====================================================
// PIS PROJECT ACTIVITY
// =====================================================

router.get(
  "/projects/:projectId/activity",
  authMiddleware,
  taskActivityController.getProjectActivity
);

router.get(
  "/event/team/:teamId/activity",
  authMiddleware,
  taskActivityController.getProjectActivity
);


// =====================================================
// PIS PROJECT PROGRESS
// =====================================================

router.get(
  "/:projectId/progress",
  projectProgressController.getProjectProgress
);


module.exports = router;