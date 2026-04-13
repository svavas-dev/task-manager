const kpiService = require("../service/kpi.service");

exports.getUserKPIs = async (req, res) => {
  try {
    const { projectId, userId } = req.params;

    if (!req.user?.id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const token = req.headers.authorization?.split(" ")[1];

    const data = await kpiService.getUserKPIs(
      projectId,
      userId,
      token
    );

    return res.status(200).json({
      message: "User KPIs fetched",
      data,
    });

  } catch (err) {
    console.error("❌ KPI ERROR:", err.message);

    return res.status(500).json({
      message: "Failed to fetch KPIs",
      error: err.message,
    });
  }
};