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

