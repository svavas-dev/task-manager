const { TaskAttachment, TaskComment, TaskVersion } = require("../models");

exports.uploadAttachment = async (taskId, file, user) => {
  return await TaskAttachment.create({
    taskId,
    fileName: file.originalname,
    fileUrl: file.path,
    uploadedBy: user.id,
  });
};

exports.getAttachments = async (taskId) => {
  return await TaskAttachment.findAll({ where: { taskId } });
};

exports.deleteAttachment = async (taskId, fileId, user) => {
  const file = await TaskAttachment.findByPk(fileId);
  if (!file) throw new Error("File not found");

  if (file.uploadedBy !== user.id) {
    throw new Error("Not allowed");
  }

  await file.destroy();
};
exports.addComment = async (taskId, message, user) => {
  return await TaskComment.create({
    taskId,
    userId: user.id,
    message,
  });
};

exports.getComments = async (taskId) => {
  return await TaskComment.findAll({
    where: { taskId },
    order: [["createdAt", "ASC"]],
  });
};



exports.getTaskHistory = async (taskId) => {
  return await TaskVersion.findAll({
    where: { taskId },
    order: [["versionNumber", "DESC"]],
  });
};

