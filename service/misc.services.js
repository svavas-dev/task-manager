const { TaskAttachment, TaskComment, TaskVersion, TaskActivity, TaskSubmission } = require("../models");
const fs = require("fs");


exports.uploadAttachment = async (taskId, file, user) => {
  return await TaskAttachment.create({
    taskId,
    fileName: file.originalname,
    fileUrl: file.path,
    uploadedBy: user.id,
  });
};

exports.getAttachments = async (taskId, user, token) => {
  const task = await Task.findByPk(taskId);

  if (!task) throw new Error("Task not found");

  const role = await pisService.getUserRoleInProject(
    task.projectId,
 
    token
  );

  const isAssignee = task.assigneeIds?.includes(user.id);

  if (role !== "LEADER" && !isAssignee) {
    throw new Error("Access denied");
  }

  const attachments = await TaskAttachment.findAll({
    where: { taskId },
    order: [["createdAt", "DESC"]],
  });

  return attachments.map(a => ({
    id: a.id,
    fileName: a.fileName,
    fileUrl: a.fileUrl,
    uploadedBy: a.uploadedBy,
    createdAt: a.createdAt,
  }));
};

exports.downloadAttachment = async (
  taskId,
  fileId,
  user
) => {

  const attachment = await TaskAttachment.findOne({
    where: {
      id: fileId,
      taskId,
    },
  });

  if (!attachment) {
    throw new Error("Attachment not found");
  }

  if (!fs.existsSync(attachment.fileUrl)) {
    throw new Error("File not found on server");
  }

  return attachment;
};

exports.downloadSubmission = async (
  taskId,
  submissionId,
  user
) => {

  const submission = await TaskSubmission.findOne({
    where: {
      id: submissionId,
      taskId,
    },
  });

  if (!submission) {
    throw new Error("Submission not found");
  }

  const attachment = await TaskAttachment.findOne({
    where: {
      submissionId: submission.id,
    },
  });

  if (!attachment) {
    throw new Error(
      "No attachment found for this submission"
    );
  }

  if (!fs.existsSync(attachment.fileUrl)) {
    throw new Error("File not found on server");
  }

  return attachment;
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



const { resolveUserNames } = require("../utils/userResolver");

exports.getTaskHistory = async (taskId, token) => {

  const history = await TaskVersion.findAll({
    where: { taskId },
    order: [["versionNumber", "DESC"]],
    raw: true,
  });

  const resolvedHistory =
    await resolveUserNames(
      history,
      "createdBy",
      token
    );

  return resolvedHistory;
};


const pisService = require("./external/pis.service");

exports.getTaskNegotiations = async (taskId, user, token) => {
  try {
    if (!taskId) {
      throw new Error("Task ID missing");
    }

    if (!user?.id) {
      throw new Error("User missing");
    }

    console.log("🔍 Fetching negotiations for task:", taskId);

    // Step 1: Check if any activity exists at all
    const sample = await TaskActivity.findOne({
      where: { taskId },
      raw: true,
    });

    if (!sample) {
      console.log("⚠️ No activity found for task:", taskId);
      return [];
    }

    console.log("✅ Activity exists. Project:", sample.projectId);

    // Step 2: Authorization
    const role = await pisService.getUserRoleInProject(
      sample.projectId,
    
      token
    );

    if (!role) {
      throw new Error("Access denied");
    }

    console.log("✅ User role:", role);

    // Step 3: Fetch negotiations
    const negotiations = await TaskActivity.findAll({
      where: {
        taskId,
        actionType: ["NEGOTIATION_REQUESTED", "NEGOTIATE"],
      },
      order: [["createdAt", "DESC"]],
      raw: true,
    });

    console.log("📦 Raw negotiation rows:", negotiations.length);

    if (!negotiations.length) {
      console.log("⚠️ No negotiation records found for this task");
      return [];
    }

    // Step 4: Safe metadata parsing
    const formatted = negotiations.map((n) => {
      let metadata = {};

      try {
        metadata =
          typeof n.metadata === "string"
            ? JSON.parse(n.metadata)
            : n.metadata || {};
      } catch (err) {
        console.error("❌ Metadata parse failed:", err);
      }

      return {
        id: n.id,
        actionType: n.actionType,
        performedBy: n.performedBy,
        reason: metadata.reason || null,
        proposedDeadline: metadata.proposedDeadline || null,
        createdAt: n.createdAt,
      };
    });

    console.log("✅ Negotiations formatted:", formatted.length);

    return formatted;

  } catch (error) {
    console.error("❌ getTaskNegotiations ERROR:", error.message);
    throw error;
  }
};

exports.getTaskRejections = async (taskId, user, token) => {

  if (!user?.id) throw new Error("User missing");

  const sample = await TaskActivity.findOne({
    where: { taskId },
  });

  if (!sample) return [];

  const role = await pisService.getUserRoleInProject(
    sample.projectId,

    token
  );

  if (!role) throw new Error("Access denied");

  const rejections = await TaskActivity.findAll({
    where: {
      taskId,
      actionType: [
        "TASK_REJECTED",
        "REJECT_TASK",
        "WORK_REJECTED"
      ],
    },
    order: [["createdAt", "DESC"]],
    raw: true,
  });

  return rejections.map(r => ({
    id: r.id,
    actionType: r.actionType,
    performedBy: r.performedBy,
    reason: r.metadata?.reason || null,
    createdAt: r.createdAt,
  }));
};
