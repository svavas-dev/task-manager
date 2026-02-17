const { TaskVersion } = require("../models");

exports.saveTaskVersion = async (
  task,
  userId,
  reason = "System Update",
  transaction
) => {

  const lastVersion = await TaskVersion.max("versionNumber", {
    where: { taskId: task.id },
    transaction,
  });

  const newVersionNumber = (lastVersion || 0) + 1;

  await TaskVersion.create({
    taskId: task.id,
    versionNumber: newVersionNumber,
    snapshot: JSON.stringify({
      status: task.status,
      progress: task.progress,
      isAtRisk: task.isAtRisk,
    }), // ✅ lightweight snapshot
    changedBy: userId,
    changeReason: reason,
  }, { transaction });
};
