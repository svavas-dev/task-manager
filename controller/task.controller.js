const taskactionservice = require("../service/taskaction.service");
const taskService = require("../service/task.service")
const taskRepo = require("../repository/task.repo");
exports.createTask = async (req, res) => {
  try {
    const task = await taskService.createTask(
      req.body,
      req.user,
      req.token     // from middleware
    );

    return res.status(201).json({
      success: true,
      message: "Task created successfully",
      data: task,
    });

  } catch (err) {
    console.error("CREATE TASK ERROR:", err.message);

    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || "Internal server error",
    });
  }
};

// controllers/task.controller.js

exports.getAllTasks = async (req, res) => {
  console.log("\n================ CONTROLLER: getAllTasks ================");
  console.log("➡️ Incoming request");
  console.log("📌 Params.projectId:", req.params.projectId);
  console.log("👤 req.user:", req.user);
  console.log("🔑 req.token exists:", !!req.token);

  try {
    const tasks = await taskService.getAllProjectTasks(
      req.params.projectId,
      req.user,
      req.token
    );

    const responsePayload = { success: true, data: tasks };

    console.log("📤 Sending response to frontend:");
    console.log("Status: 200");
    console.log("📦 Payload structure:", {
      success: responsePayload.success,
      dataType: Array.isArray(tasks) ? "Array" : typeof tasks,
      dataLength: tasks?.length || 0
    });

    res.json(responsePayload);

  } catch (err) {
    console.error("💥 CONTROLLER ERROR:", err.message);

    const errorPayload = {
      success: false,
      message: err.message
    };

    console.log("📤 Sending ERROR response:");
    console.log("Status:", err.statusCode || 500);
    console.log("Payload:", errorPayload);

    res.status(err.statusCode || 500).json(errorPayload);
  }

  console.log("================ END CONTROLLER =================\n");
};

exports.getMyTasks = async (req, res) => {
  try {
    const tasks = await taskService.getMyAssignedTasks(
      req.params.projectId,
      req.user,
      req.token
    );
    res.json({ success: true, data: tasks });
  } catch (err) {
  console.error("💥 FULL ERROR:", err);
  res.status(500).json({ success: false, message: err.message });
}

};
exports.getMypersonalTasks = async (req, res) => {
  try {
    const tasks = await taskService.getMyPersonalTasks(
      req.user,
      req.token
    );
    res.json({ success: true, data: tasks });
  } catch (err) {
  console.error("💥 FULL ERROR:", err);
  res.status(500).json({ success: false, message: err.message });
}

};
exports.getTasksByStatus = async (req, res) => {
  try {
    const tasks = await taskService.getTasksByStatus(
      req.params.projectId,
      req.params.status,
      req.user,
      req.token
    );
    res.json({ success: true, data: tasks });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

// controller/task.controller.js



exports.getTaskDetail = async (req, res) => {
  try {
    const taskId = req.params.taskId;
    const user = req.user;
    const token = req.token;

    const result = await taskService.getTaskDetail(taskId, user, token);

    res.status(200).json({ success: true, data: result });
  } catch (err) {
    console.error("GET TASK DETAIL ERROR:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};


exports.performTaskAction = async (req, res) => {
  try {
    const { action, payload } = req.body;

    const updatedTask = await taskactionservice.performTaskAction(
      req.params.taskId,
      action,
      req.user,
      req.token,   // ✅ token instead of role
      payload
    );

    res.json({ success: true, data: updatedTask });

  } catch (err) {
    console.error("TASK ACTION ERROR:", err.message);
    res.status(400).json({ success: false, message: err.message });
  }
};

exports.taskActionController = async (req, res) => {
  try {
    const { action } = req.body;

    const task = await taskActionService.performTaskAction(
      req.params.taskId,
      action,
      req.user
    );

    res.json({ success: true, data: task });

  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};
exports.convertOutcomeToSubtask = async (req, res) => {
  try {
    const { taskId, index } = req.params;
    const userId = req.user.id;
console.log("PARENT FOUND:", parent?.id);

    const subtask = await taskService.convertOutcomeToSubtask(
      taskId,
      parseInt(index, 10),
      userId
    );

    return res.status(201).json({
      success: true,
      message: "Outcome converted to subtask",
      data: subtask,
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};

exports.getSubtasks = async (req, res) => {
  try {
    const taskId = req.params.taskId;
    const user = req.user;      // from auth middleware
    const token = req.token;    // from auth middleware

    if (!taskId) {
      return res.status(400).json({
        success: false,
        message: "Task ID is required",
      });
    }

    const result = await taskService.getSubtasks(taskId, user, token);

    res.status(200).json({
      success: true,
      data: result,
    });

  } catch (err) {
    console.error("GET SUBTASKS ERROR:", err.message);

    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

/* ===============================================
   GET OUTCOME STATUS MAPPING
=============================================== */
exports.getOutcomeStatus = async (req, res) => {
  try {
    const { taskId } = req.params;

    const outcomes = await taskService.getOutcomeStatus(taskId);

    res.status(200).json({
      success: true,
      data: outcomes,
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};