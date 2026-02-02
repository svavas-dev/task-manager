const { TaskVersion } = require("../models");

exports.saveTaskVersion = async (task, userId, reason = "System Update") => {
  const lastVersion = await TaskVersion.max("versionNumber", {
    where: { taskId: task.id },
  });

  const newVersionNumber = (lastVersion || 0) + 1;

  await TaskVersion.create({
    taskId: task.id,
    versionNumber: newVersionNumber,
    snapshot: task.toJSON(), // FULL TASK SNAPSHOT
    changedBy: userId,
    changeReason: reason,
  });
};
