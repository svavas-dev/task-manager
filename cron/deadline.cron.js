const cron = require("node-cron");

const {
  runAllBlockAutomations,
  autoResolveDependentTasks,
} = require("../service/block.automation.service");

/* ======================================
   MASTER AUTOMATION RUNNER
====================================== */
const runTaskAutomations =
  async () => {
    console.log(
      "⚙️ Running task automations..."
    );

    try {
      await runAllBlockAutomations();

      console.log(
        "✅ Task automations completed"
      );
    } catch (err) {
      console.error(
        "❌ Automation error:",
        err.message
      );
    }
  };

/* ======================================
   OPTIONAL MANUAL DEPENDENCY TRIGGER
   (Can be called after task completed)
====================================== */
const runDependencyCheck =
  async (completedTaskId) => {
    try {
      await autoResolveDependentTasks(
        completedTaskId
      );
    } catch (err) {
      console.error(
        "❌ Dependency check error:",
        err.message
      );
    }
  };

/* ======================================
   SCHEDULES
====================================== */

/*
Every 5 minutes:
✅ Auto start tasks
✅ Auto unblock external blockers
✅ Deadline expiry
✅ Review risk flags
*/
cron.schedule(
  "*/5 * * * *",
  runTaskAutomations
);

/* ======================================
   EXPORTS
====================================== */
module.exports = {
  runTaskAutomations,
  runDependencyCheck,
};