require("dotenv").config();
const express = require("express");
const cors = require("cors");

const { sequelize } = require("./models");   // ✅ NOW IT WORKS
const taskRoutes = require("./routes/taskroutes");

const app = express();

app.use(cors());

app.use(express.json());
require("./cron/deadline.cron");

app.use("/api/tasks", taskRoutes);
sequelize.sync({ alter: true })   // auto-update tables safely
  .then(() => {
    console.log("✅ Models synced");
    app.listen(process.env.PORT || 7000, () => {
      console.log(`🚀 TMS running on port ${process.env.PORT || 7000}`);
    });
  })
  .catch(err => {
    console.error("❌ DB sync failed:", err);
  });
app.get("/", (req, res) => {
  res.send("TMS is running...");
});

app.use((err, req, res, next) => {
  console.error("Server Error:", err);
  res.status(500).json({ message: "Internal Server Error" });
});

(async () => {
  try {
    await sequelize.authenticate();
    console.log("✓ Database connected");

    // 🔥 THIS CREATES TABLES
    await sequelize.sync({ alter: true });
    console.log("✅ Models synced");

    const PORT = process.env.PORT || 7000;
    app.listen(PORT, () => {
      console.log(`🚀 TMS running on port ${PORT}`);
    });

  } catch (err) {
    console.error("❌ DB Connection Failed:", err);
  }
})();
