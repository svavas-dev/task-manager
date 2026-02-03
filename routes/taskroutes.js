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
router.get("/project/:projectId/status/:status", authMiddleware, taskController.getTasksByStatus);
router.get("/:taskId", authMiddleware, taskController.getTaskDetail);
router.post("/:taskId/action", authMiddleware, taskController.performTaskAction);
router.post("/:taskId/action", authMiddleware, taskController.taskActionController);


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

module.exports = router;
