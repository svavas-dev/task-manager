const taskService = require("../service/task.service");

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

exports.getAllTasks = async (req, res) => {
  try {
    const tasks = await taskService.getAllProjectTasks(
      req.params.projectId,
      req.user,
      req.token
    );
    res.json({ success: true, data: tasks });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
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
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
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

exports.getTaskDetail = async (req, res) => {
  try {
    const task = await taskService.getTaskDetail(
      req.params.taskId,
      req.user,
      req.token
    );
    res.json({ success: true, data: task });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

