require("dotenv").config();

// Suppress non-error console logs in production so only errors and warnings appear
if (process.env.NODE_ENV === "production") {
  console.log = () => {};
  console.info = () => {};
  console.debug = () => {};
  console.trace = () => {};
}

const express = require("express");
const cors = require("cors");

const { sequelize } = require("./models");
const taskRoutes = require("./routes/taskroutes");
const analyticsRoutes = require("./routes/analytics.routes");
console.log("✅ ANALYTICS MOUNTED");
const app = express();

// Middleware
app.use(cors());
app.use(express.json());
require("./cron/deadline.cron");

// Routes
app.use("/api/tasks", taskRoutes);
app.use("/api/analytics", analyticsRoutes);
app.get("/", (req, res) => {
  res.send("TMS is running...");
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Server Error:", err);
  res.status(500).json({ message: "Internal Server Error" });
});

// 🔥 Start Server AFTER DB Connection
(async () => {
  try {
    await sequelize.authenticate();
    console.log("✓ Database connected");

    // Uncomment if you want auto table sync
    // await sequelize.sync({ alter: true });
    // console.log("✅ Models synced");

    const PORT = process.env.PORT || 7000;

    app.listen(PORT, () => {
      console.log(`🚀 TMS running on port ${PORT}`);
    });

  } catch (err) {
    console.error("❌ DB Connection Failed:", err);
  }
})();
