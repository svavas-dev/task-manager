const miscService = require("../service/misc.services");

// 📎 Upload attachment
exports.uploadAttachment = async (req, res) => {
  try {
    const result = await miscService.uploadAttachment(
      req.params.taskId,
      req.file,
      req.user
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// 📎 Get attachments
exports.getAttachments = async (req, res) => {
  try {
    const attachments = await miscService.getAttachments(req.params.taskId);

    return res.status(200).json({
      success: true,
      data: attachments,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

const path = require("path");

exports.downloadAttachment = async (req, res) => {
  try {

    const attachment =
      await miscService.downloadAttachment(
        req.params.taskId,
        req.params.fileId,
        req.user
      );

    return res.download(
      path.resolve(attachment.fileUrl),
      attachment.fileName
    );

  } catch (err) {
    return res.status(400).json({
      message: err.message,
    });
  }
};

exports.downloadSubmission = async (req, res) => {
  try {

    const attachment =
      await miscService.downloadSubmission(
        req.params.taskId,
        req.params.submissionId,
        req.user
      );

    return res.download(
      path.resolve(attachment.fileUrl),
      attachment.fileName
    );

  } catch (err) {
    return res.status(400).json({
      message: err.message,
    });
  }
};

// 📎 Delete attachment
exports.deleteAttachment = async (req, res) => {
  try {
    await miscService.deleteAttachment(
      req.params.taskId,
      req.params.fileId,
      req.user
    );
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// 💬 Add comment
exports.addComment = async (req, res) => {
  try {
    const data = await miscService.addComment(
      req.params.taskId,
      req.body.message,
      req.user
    );
    res.json(data);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// 💬 Get comments
exports.getComments = async (req, res) => {
  try {
    const data = await miscService.getComments(req.params.taskId);
    res.json(data);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// 🧾 History
exports.getTaskHistory = async (req, res) => {
  try {
    const history = await miscService.getTaskHistory(req.params.taskId, req.token);
    res.json(history);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};


exports.getRejections = async (req, res) => {
  try {
    const { taskId } = req.params;

    const data = await miscService.getTaskRejections(
      taskId,
      req.user,
      req.token
    );

    res.json({ success: true, data });

  } catch (err) {
    console.error("REJECTION FETCH ERROR:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getNegotiations = async (req, res) => {
  try {
    const { taskId } = req.params;

    const data = await miscService.getTaskNegotiations(
      taskId,
      req.user,
      req.token
    );

    res.json({ success: true, data });

  } catch (err) {
    console.error("NEGOTIATION FETCH ERROR:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};
