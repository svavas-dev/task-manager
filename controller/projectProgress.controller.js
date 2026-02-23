const progressService = require("../service/projectprogress.service");

exports.getProjectProgress = async (req, res) => {
  try {
    const { projectId } = req.params;

    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        message: "Authorization token missing"
      });
    }

    const result =
      await progressService.calculateProjectProgress(
        projectId,
        token
      );

    return res.status(200).json(result);

  } catch (err) {
    console.error("PROJECT PROGRESS ERROR:", err.message);

    return res.status(500).json({
      message: "Unable to calculate project progress"
    });
  }
};