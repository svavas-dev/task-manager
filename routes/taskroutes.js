const express = require("express");
const router = express.Router();
const multer = require("multer");

const authMiddleware = require("../middleware/auth.middleware");
const taskController = require("../controller/task.controller");
const misc=require("../controller/misc.controller")
const upload = multer({ dest: "uploads/" });

// Create Task
router.post(
  "/",
  authMiddleware,          
     
  taskController.createTask 
);

router.get("/project/:projectId/all", authMiddleware, taskController.getAllTasks);
router.get("/project/:projectId/my", authMiddleware, taskController.getMyTasks);
router.get("/my", authMiddleware, taskController.getMypersonalTasks);

router.get("/project/:projectId/status/:status", authMiddleware, taskController.getTasksByStatus);
router.get("/:taskId", authMiddleware, taskController.getTaskDetail);
router.post("/:taskId/action", authMiddleware, taskController.performTaskAction);



// Upload attachment
router.post(
  "/:taskId/attachments",
  authMiddleware,
  upload.single("file"),
  misc.uploadAttachment
);

// Get all attachments for task
router.get(
  "/:taskId/attachments",
  authMiddleware,
  misc.getAttachments
);

// Delete attachment
router.delete(
  "/:taskId/attachments/:fileId",
  authMiddleware,
  misc.deleteAttachment
);


// Add comment / query
router.post(
  "/:taskId/comments",
  authMiddleware,
  misc.addComment
);

// Get task discussion
router.get(
  "/:taskId/comments",
  authMiddleware,
  misc.getComments
);


router.get(
  "/:taskId/history",
  authMiddleware,
  misc.getTaskHistory
);

router.post(
  "/tasks/:taskId/outcomes/:index/convert",
  authMiddleware,
  taskController.convertOutcomeToSubtask
);


/* =====================================================
   2️⃣ GET SUBTASKS OF A TASK
   Used to show breakdown tree under parent
===================================================== */
router.get(
  "/tasks/:taskId/subtasks",
  authMiddleware,
  taskController.getSubtasks
);


/* =====================================================
   3️⃣ GET OUTCOME → SUBTASK STATUS MAPPING
   Shows which outcomes are converted & their state
===================================================== */
router.get(
  "/tasks/:taskId/outcomes/status",
  authMiddleware,
  taskController.getOutcomeStatus
);
module.exports = router;
