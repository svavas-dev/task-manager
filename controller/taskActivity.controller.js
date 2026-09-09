const taskActivityService = require("../service/taskActivity.service");

exports.getTaskActivity = async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;      // assuming auth middleware
    const token = req.token;    // assuming token passed from middleware

    const activities = await taskActivityService.getTaskActivity(
      id,
      user,
      token
    );

    res.status(200).json({
      success: true,
      data: activities,
    });

  } catch (err) {
    console.error("GET TASK ACTIVITY ERROR:", err.message);
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};

// controllers/taskActivity.controller.js



exports.getProjectActivity = async (req, res) => {
  try {
    const context =
      req.query.context ||
      req.body?.context ||
      req.headers["x-context"] ||
      (req.params.teamId ? "EVENT" : "PIS");

    const projectId =
      context === "EVENT"
        ? req.params.teamId || req.params.projectId
        : req.params.projectId;

    const user = req.user;
    const token = req.token;

    // 👇 read limit from query
    const limit = req.query.limit ? parseInt(req.query.limit) : null;

    const activities = await taskActivityService.getProjectActivity(
      projectId,
      user,
      token,
      limit,
      context
    );

    res.status(200).json({
      success: true,
      data: activities,
    });

  } catch (err) {
    console.error("GET PROJECT ACTIVITY ERROR:", err.message);

    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};
