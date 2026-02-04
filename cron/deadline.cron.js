const cron = require("node-cron");
const Task = require("../models/tasks");
const { op } = require("sequelize")
const runDeadlineChecks = async () => {
  console.log("⏰ Running task deadline checker...");

  const now = new Date();

  try {
    // 1️⃣ ASSIGNED → IN_PROGRESS when startDate reached
    await Task.update(
      { status: "IN_PROGRESS" },
      {
        where: {
          status: "ASSIGNED",
          startDate: { [Op.lte]: now }
        }
      }
    );

    // 2️⃣ BLOCKED → FAILED when deadline passed
    await Task.update(
      { status: "FAILED" },
      {
        where: {
          status: "BLOCKED",
          deadline: { [Op.lt]: now }
        }
      }
    );

    // 3️⃣ IN_PROGRESS → MISSED when deadline passed
    await Task.update(
      { status: "MISSED" },
      {
        where: {
          status: "IN_PROGRESS",
          deadline: { [Op.lt]: now }
        }
      }
    );

    // 4️⃣ UNDER_REVIEW → AT RISK
    await Task.update(
      { isAtRisk: true },
      {
        where: {
          status: "UNDER_REVIEW",
          updatedAt: { [Op.lt]: new Date(now - 2 * 24 * 60 * 60 * 1000) } // 2 days
        }
      }
    );

    console.log("✅ Deadline check completed");
  } catch (err) {
    console.error("❌ Deadline cron error:", err.message);
  }
};

// 🕒 Run every 10 minutes
cron.schedule("*/10 * * * *", runDeadlineChecks);

module.exports = runDeadlineChecks;
