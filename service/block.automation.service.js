const { Op } = require("sequelize");
const { Task } = require("../models");
const { performTaskAction } = require("./taskaction.service");

/* =====================================================
   SYSTEM USER
===================================================== */
const SYSTEM_USER = {
  id: "SYSTEM",
  name: "Workflow Engine",
  role: "SYSTEM",
};

/* =====================================================
   1. INTERNAL DEPENDENCY AUTO UNBLOCK
   Trigger when dependency task completes
===================================================== */
exports.autoResolveDependentTasks = async (
  completedTaskId
) => {
  try {
    const blockedTasks =
      await Task.findAll({
        where: {
          status: "BLOCKED",
          blockerType:
            "DEPENDENCY_TASK",
          blockedByTaskId:
            completedTaskId,
        },
      });

    for (const task of blockedTasks) {
      try {
        await performTaskAction(
          task.id,
          "RESOLVE_BLOCKER",
          SYSTEM_USER,
          null,
          {
            resolutionSource:
              "DEPENDENCY_COMPLETED",
          }
        );

        console.log(
          `✅ Auto-unblocked task ${task.id}`
        );
      } catch (err) {
        console.error(
          `❌ Failed to unblock task ${task.id}`,
          err.message
        );
      }
    }

    return true;
  } catch (error) {
    console.error(
      "❌ autoResolveDependentTasks failed:",
      error
    );
    return false;
  }
};

/* =====================================================
   2. EXTERNAL ETA AUTO UNBLOCK
===================================================== */
exports.autoResolveExternalBlockers =
  async () => {
    try {
      const now = new Date();

      const blockedTasks =
        await Task.findAll({
          where: {
            status: "BLOCKED",
            blockerType:
              "EXTERNAL_DEPENDENCY",
            externalDependencyEta: {
              [Op.lte]: now,
            },
          },
        });

      for (const task of blockedTasks) {
        try {
          await performTaskAction(
            task.id,
            "RESOLVE_BLOCKER",
            SYSTEM_USER,
            null,
            {
              resolutionSource:
                "ETA_REACHED",
            }
          );

          console.log(
            `✅ ETA resolved task ${task.id}`
          );
        } catch (err) {
          console.error(
            `❌ Failed resolving ${task.id}`,
            err.message
          );
        }
      }

      return true;
    } catch (error) {
      console.error(
        "❌ autoResolveExternalBlockers failed:",
        error
      );
      return false;
    }
  };

/* =====================================================
   3. START TASKS WHEN START DATE ARRIVES
===================================================== */
exports.autoStartTasks = async () => {
  try {
    const now = new Date();

    const tasks =
      await Task.findAll({
        where: {
          startDate: {
            [Op.lte]: now,
          },
          status: {
            [Op.in]: [
              "ASSIGNED",
              "ACCEPTED",
            ],
          },
        },
      });

    for (const task of tasks) {
      try {
        const action =
          task.status === "ASSIGNED"
            ? "ACCEPT_TASK"
            : "START_WORK";

        await performTaskAction(
          task.id,
          action,
          SYSTEM_USER,
          null,
          {}
        );

        if (
          action === "ACCEPT_TASK"
        ) {
          await performTaskAction(
            task.id,
            "START_WORK",
            SYSTEM_USER,
            null,
            {}
          );
        }

        console.log(
          `🚀 Auto started task ${task.id}`
        );
      } catch (err) {
        console.error(
          `❌ Auto start failed ${task.id}`,
          err.message
        );
      }
    }

    return true;
  } catch (error) {
    console.error(
      "❌ autoStartTasks failed:",
      error
    );
    return false;
  }
};

/* =====================================================
   4. DEADLINE CHECKER
===================================================== */
exports.autoCheckDeadlines =
  async () => {
    try {
      const now = new Date();

      const tasks =
        await Task.findAll({
          where: {
            deadline: {
              [Op.lt]: now,
            },
            status: {
              [Op.notIn]: [
                "COMPLETED",
                "FAILED",
                "MISSED",
                "BLOCKED",
                "BLOCKER_PENDING_APPROVAL",
              ],
            },
          },
        });

      for (const task of tasks) {
        try {
          await performTaskAction(
            task.id,
            "AUTO_DEADLINE_EXPIRE",
            SYSTEM_USER,
            null,
            {}
          );

          console.log(
            `⏰ Deadline expired: ${task.id}`
          );
        } catch (err) {
          console.error(
            `❌ Deadline fail ${task.id}`,
            err.message
          );
        }
      }

      return true;
    } catch (error) {
      console.error(
        "❌ autoCheckDeadlines failed:",
        error
      );
      return false;
    }
  };

/* =====================================================
   5. REVIEW TASKS BECOMING AT RISK
===================================================== */
exports.autoFlagReviewRisk =
  async () => {
    try {
      const twoDaysAgo =
        new Date(
          Date.now() -
            2 *
              24 *
              60 *
              60 *
              1000
        );

      await Task.update(
        {
          isAtRisk: true,
        },
        {
          where: {
            status:
              "UNDER_REVIEW",
            updatedAt: {
              [Op.lt]:
                twoDaysAgo,
            },
          },
        }
      );

      return true;
    } catch (error) {
      console.error(
        "❌ autoFlagReviewRisk failed:",
        error
      );
      return false;
    }
  };

/* =====================================================
   6. RUN ALL AUTOMATIONS
===================================================== */
exports.runAllBlockAutomations =
  async () => {
    await exports.autoStartTasks();
    await exports.autoResolveExternalBlockers();
    await exports.autoCheckDeadlines();
    await exports.autoFlagReviewRisk();
  };