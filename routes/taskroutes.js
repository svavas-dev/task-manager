const express = require("express");
const router = express.Router();
const multer = require("multer");

const authMiddleware = require("../middleware/auth.middleware");
const taskController = require("../controller/task.controller");
const misc=require("../controller/misc.controller")
const upload = multer({ dest: "uploads/" });
const taskActivityController = require("../controller/taskActivity.controller")
const projectProgressController = require("../controller/projectprogress.controller")
const kpicontroller = require("../controller/kpi.controller")
// Create Task
router.post(
  "/",
  authMiddleware,           
  taskController.createTask 
);
console.log("✅ KPI ROUTE FILE LOADED");
// LIST ROUTES
router.get(
  "/kpi/project/:projectId/users/:userId/performance",
  authMiddleware,
  kpicontroller.getUserKPIs
);
router.get("/project/:projectId/all", authMiddleware, taskController.getAllTasks);
router.get("/project/:projectId/my", authMiddleware, taskController.getMyTasks);
router.get("/project/:projectId/status/:status", authMiddleware, taskController.getTasksByStatus);
router.get("/my", authMiddleware, taskController.getMypersonalTasks);

// DETAIL & NESTED (put after)
router.get("/detail/:taskId", authMiddleware, taskController.getTaskDetail);
router.post("/:taskId/action", authMiddleware,upload.array("attachments"),  taskController.performTaskAction);

router.post("/:taskId/outcomes/:index/convert", authMiddleware, taskController.convertOutcomeToSubtask);
router.get("/:taskId/subtasks", authMiddleware, taskController.getSubtasks);
router.get("/:taskId/outcomes/status", authMiddleware, taskController.getOutcomeStatus);

// ATTACHMENTS
// ATTACHMENTS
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

// NEW - download attachment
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

// NEW - download submission file
router.get(
  "/:taskId/submissions/:submissionId/download",
  authMiddleware,
  misc.downloadSubmission
);

// COMMENTS
router.post("/:taskId/comments", authMiddleware, misc.addComment);
router.get("/:taskId/comments", authMiddleware, misc.getComments);

router.get("/:taskId/submissions", authMiddleware, taskController.getTaskSubmissions);
router.get("/:taskId/submissions/:submissionId", authMiddleware, taskController.getSingleSubmission);
// HISTORY
router.get("/:taskId/history", authMiddleware, misc.getTaskHistory);

router.get("/projects/:projectId/task-trend",
  authMiddleware,
  taskController.getProjectTaskTrend
)

router.get("/upcoming/:projectId", authMiddleware, taskController.getUpcomingMilestones);


router.get(
  "/:id/activity",
  authMiddleware,
  taskActivityController.getTaskActivity
);


router.get("/:taskId/rejections", authMiddleware, misc.getRejections);
router.get("/:taskId/negotiations", authMiddleware, misc.getNegotiations);

router.put(
  "/:taskId",
  authMiddleware,
  taskController.editTask
);
router.get("/:taskId/versions", authMiddleware, taskController.getTaskVersions);
// routes/taskActivity.routes.js

router.get(
  "/projects/:projectId/activity",
  authMiddleware,
  taskActivityController.getProjectActivity
);
router.get(
  "/:projectId/progress",
  projectProgressController.getProjectProgress
);

// TASK DROPDOWN (for blocker dependency modal)
router.get(
  "/project/:projectId/dropdown",
  authMiddleware,
  taskController.getTaskDropdown
);

/* =====================================================
   routes/task.routes.js (ADD THESE 3 BLOCKS)
===================================================== */

// 🔥 BLOCKER QUEUE APIs (place before /:taskId routes)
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
 module.exports = router;