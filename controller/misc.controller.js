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
    const data = await miscService.getAttachments(req.params.taskId);
    res.json(data);
  } catch (err) {
    res.status(400).json({ message: err.message });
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
    const history = await miscService.getTaskHistory(req.params.taskId);
    res.json(history);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};
