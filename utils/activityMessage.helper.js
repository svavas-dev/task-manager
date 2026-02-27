const generateActivityMessage = (action, task) => {
  const title = task.title;
  const type = task.level === 0 ? "task" : "subtask";

  switch (action) {
    case "ACCEPT_TASK":
      return `accepted ${type} "${title}"`;

    case "START_WORK":
      return `started work on ${type} "${title}"`;

    case "SUBMIT_WORK":
    case "WORK_SUBMITTED":
      return `submitted work for ${type} "${title}"`;

    case "APPROVE_WORK":
      return `approved work for ${type} "${title}"`;

    case "REJECT_WORK":
      return `rejected submission for ${type} "${title}"`;

    case "MARK_AS_DONE":
      return `marked ${type} "${title}" as completed`;

    case "RAISE_BLOCKER":
      return `raised blocker on ${type} "${title}"`;

    case "REOPEN_TASK":
      return `reopened ${type} "${title}"`;

    case "TASK_EDITED":
      return `updated ${type} "${title}"`;

    default:
      return `updated ${type} "${title}"`;
  }
};

module.exports = {
  generateActivityMessage,
};