const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/auth.middleware");
const taskController = require("../controller/task.controller");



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
module.exports = router;
