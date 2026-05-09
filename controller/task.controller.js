const taskactionservice = require("../service/taskaction.service");
const taskService = require("../service/task.service")
const taskRepo = require("../repository/task.repo");
const { Task, TaskSubmission, TaskAttachment, TaskComment, TaskVersion } = require("../models");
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
    const { action } = req.body;

    let payload = {};

    if (action === "SUBMIT_WORK") {
      payload = {
        workDescription: req.body.workDescription,
        attachments: req.files || [],
      };
    } else {
      payload = req.body.payload;
    }

    const updatedTask = await taskactionservice.performTaskAction(
      req.params.taskId,
      action,
      req.user,
      req.token,
      payload,
      req
    );

    res.json({ success: true, data: updatedTask });

  } catch (err) {
  console.error("❌ Task action failed:", err.message);

  return res.status(400).json({
    success: false,
    message: err.message || "Task action failed",
  });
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



const { Op } = require("sequelize");

exports.getTaskSubmissions = async (req, res) => {
  try {
    const { taskId } = req.params;

    console.log("\n=========== GET PARENT SUBMISSIONS ===========");
    console.log("📌 Parent Task ID:", taskId);

    // 1️⃣ Find subtasks
    const subtasks = await Task.findAll({
      where: { parentTaskId: taskId },
      attributes: ["id", "title"],
    });

    const subtaskIds = subtasks.map((st) => st.id);

    console.log("🧩 Subtasks Found:", subtaskIds.length);

    if (subtaskIds.length === 0) {
      console.log("⚠️ No subtasks found.");

      return res.json({
        success: true,
        data: [],
      });
    }

    // 2️⃣ Fetch submissions of those subtasks
    const submissions = await TaskSubmission.findAll({
      where: {
        taskId: {
          [Op.in]: subtaskIds,
        },
      },

      include: [
        {
          model: TaskAttachment,
          as: "submissionAttachments",
        },
      ],

      order: [["createdAt", "DESC"]],
    });

    console.log("📦 Submissions Found:", submissions.length);

    return res.json({
      success: true,
      data: submissions,
    });

  } catch (err) {
    console.error("\n💥 Submission fetch error:");
    console.error(err);
    console.error("MESSAGE:", err.message);
    console.error("STACK:", err.stack);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch submissions",
      error: err.message,
    });
  }
};

exports.getSingleSubmission = async (req, res) => {
  try {
    const { submissionId } = req.params;

    const submission = await TaskSubmission.findByPk(submissionId, {
      include: [
        {
          model: TaskAttachment,
          as: "attachments",
        },
      ],
    });

    if (!submission)
      return res.status(404).json({
        success: false,
        message: "Submission not found",
      });

    return res.status(200).json({
      success: true,
      data: submission,
    });

  } catch (err) {
    console.error("Get single submission error:", err);
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

const analyticsService = require("../service/projectTaskAnalytics.service");

exports.getProjectTaskTrend = async (req, res) => {
  console.log("\n=========== CONTROLLER: getProjectTaskTrend ===========");
  console.log("➡️ Project ID:", req.params.projectId);
  console.log("👤 User:", req.user?.id);
  console.log("🔑 Token exists:", !!req.token);

  try {
    const { projectId } = req.params;

    if (!projectId) {
      console.log("❌ Missing projectId in params");
      return res.status(400).json({
        success: false,
        message: "Project ID required",
      });
    }

    const data = await analyticsService.getProjectTaskTrendService(projectId);

    console.log("📊 Trend Data Returned:");
    console.log("Total entries:", data?.total?.length || 0);
    console.log("Completed entries:", data?.completed?.length || 0);
    console.log("Raw Data:", data);

    return res.status(200).json({
      success: true,
      data,
    });

  } catch (error) {
    console.error("💥 ERROR in getProjectTaskTrend:");
    console.error("Message:", error.message);
    console.error("Stack:", error.stack);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to fetch project task trend",
      errorType: error.name || "UnknownError",
    });
  } finally {
    console.log("=========== END CONTROLLER ===========\n");
  }
};

exports.getUpcomingMilestones = async (req, res) => {
  try {
    const { projectId } = req.params;

    const milestones =
      await taskService.getUpcomingMilestones(
        projectId
      );

    return res.status(200).json({
      success: true,
      data: milestones,
    });

  } catch (error) {
    console.error(
      "GET UPCOMING MILESTONES ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch upcoming milestones",
    });
  }
};


exports.editTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const updates = req.body;

    const user = req.user; // from auth middleware
    const token = req.headers.authorization?.split(" ")[1];

    if (!taskId)
      return res.status(400).json({
        success: false,
        message: "Task ID is required",
      });

    if (!updates || Object.keys(updates).length === 0)
      return res.status(400).json({
        success: false,
        message: "No updates provided",
      });

    const updatedTask = await taskactionservice.editTask(
      taskId,
      updates,
      user,
      token
    );

    return res.status(200).json({
      success: true,
      message: "Task updated successfully",
      data: updatedTask,
    });

  } catch (error) {
    console.error("❌ EDIT TASK ERROR:", error.message);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to edit task",
    });
  }
};
exports.getTaskVersions = async (req, res) => {
  try {
    const versions = await TaskVersion.findAll({
      where: { taskId: req.params.taskId },
      order: [["versionNumber", "DESC"]],
    });

    res.json({
      success: true,
      data: versions,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

/* =====================================================
   GET TASK DROPDOWN OPTIONS
   For dependency blocker modal
===================================================== */
exports.getTaskDropdown = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { taskId, search } = req.query;

    const tasks = await taskService.getTaskDropdown(
      projectId,
      taskId,
      req.user,
      req.token,
      search
    );

    return res.status(200).json({
      success: true,
      data: tasks
    });

  } catch (err) {
    console.error(
      "GET TASK DROPDOWN CONTROLLER ERROR:",
      err.message
    );

    return res.status(
      err.statusCode || 500
    ).json({
      success: false,
      message:
        err.message ||
        "Failed to fetch task dropdown"
    });
  }
};

/* =====================================================
   controller/task.controller.js (ADD THESE 3 BLOCKS)
===================================================== */

/* =====================================================
   GET PENDING BLOCKERS
===================================================== */
exports.getPendingBlockers = async (req, res) => {
  try {
    const data = await taskService.getPendingBlockers(
      req.params.projectId,
      req.user,
      req.token
    );

    return res.status(200).json({
      success: true,
      data,
    });

  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};

/* =====================================================
   GET ACTIVE BLOCKED TASKS
===================================================== */
exports.getActiveBlockedTasks = async (req, res) => {
  try {
    const data = await taskService.getActiveBlockedTasks(
      req.params.projectId,
      req.user,
      req.token
    );

    return res.status(200).json({
      success: true,
      data,
    });

  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};

/* =====================================================
   BLOCKER SUMMARY
===================================================== */
exports.getBlockerSummary = async (req, res) => {
  try {
    const data = await taskService.getBlockerSummary(
      req.params.projectId,
      req.user,
      req.token
    );

    return res.status(200).json({
      success: true,
      data,
    });

  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};

