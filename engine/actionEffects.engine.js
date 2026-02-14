const { Task, TaskComment, TaskAttachment, TaskSubmission } = require("../models");

exports.applyActionEffects = async (task, action, payload, user, req)=> {
  switch (action) {

    /* ==========================
       🟢 SUBTASK: SUBMIT WORK
    ========================== */
case "SUBMIT_WORK": {

  console.log("\n=========== SUBMIT WORK START ===========");
  console.log("📌 Task ID:", task.id);
  console.log("👤 Submitted By:", user.id);
  console.log("📝 Description:", req.body.workDescription);

  const lastSubmission = await TaskSubmission.findOne({
    where: { taskId: task.id },
    order: [["versionNumber", "DESC"]],
  });

  const nextVersion = lastSubmission
    ? lastSubmission.versionNumber + 1
    : 1;

  const submission = await TaskSubmission.create({
    taskId: task.id,
    submittedBy: user.id,
    versionNumber: nextVersion,
    description: req.body.workDescription,
  });

  console.log("✅ Submission Created:", submission.id);

  // 🔥 THIS IS THE FIX
  if (req.files && req.files.length > 0) {
    console.log("📎 Attachments Received:", req.files.length);

    for (const file of req.files) {
      await TaskAttachment.create({
        taskId: task.id,
        submissionId: submission.id,
        fileName: file.originalname,
        fileUrl: file.path,
        uploadedBy: user.id,
      });
    }
  } else {
    console.log("📎 No attachments provided");
  }

  task.submittedAt = new Date();
  await task.save();

  console.log("=========== SUBMIT WORK END ===========\n");
  break;
}




    /* ==========================
       🏁 PARENT: MARK AS DONE
    ========================== */
    case "MARK_AS_DONE": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🏁 PARENT TASK MARKED AS DONE`,
      });
      break;
    }

    /* ==========================
       🔍 MOVE TO REVIEW
    ========================== */
    case "MOVE_TO_REVIEW": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🔍 TASK MOVED TO REVIEW`,
      });
      break;
    }

    /* ==========================
       ✅ APPROVE WORK
    ========================== */
case "APPROVE_WORK": {

  if (task.level !== 0) {
    throw new Error("Only parent tasks can be approved");
  }

  if (task.status !== "UNDER_REVIEW") {
    throw new Error("Task must be under review to approve");
  }

  const subtasks = await Task.findAll({
    where: { parentTaskId: task.id }
  });

  if (!subtasks.length) {
    throw new Error("No subtasks found");
  }

  const notSubmitted = subtasks.filter(st =>
    st.status !== "SUBMITTED"
  );

  if (notSubmitted.length) {
    throw new Error("All subtasks must be submitted before approval");
  }

  const now = new Date();

  // Mark all subtasks completed
  for (const subtask of subtasks) {
    subtask.status = "COMPLETED";
    subtask.completedAt = now;   // 🔥 IMPORTANT
    await subtask.save();
  }

  // Also complete parent task
  task.status = "COMPLETED";
  task.completedAt = now;       // 🔥 IMPORTANT
  await task.save();

  break;
}




    /* ==========================
       🔁 REJECT WORK
    ========================== */
    case "REJECT_WORK": {

      const latestSubmission = await TaskSubmission.findOne({
        where: { taskId: task.id, status: "PENDING" },
        order: [["versionNumber", "DESC"]],
      });

      if (!latestSubmission)
        throw new Error("No pending submission found");

      latestSubmission.status = "REJECTED";
      latestSubmission.reviewedBy = user.id;
      latestSubmission.reviewComment = payload?.reason || "Rework required";
      latestSubmission.reviewedAt = new Date();
      await latestSubmission.save();

      break;
    }

    /* ==========================
       🔄 REOPEN TASK
    ========================== */
    case "REOPEN_TASK": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🔄 TASK REOPENED FOR REWORK`,
      });
      break;
    }

    /* ==========================
       🔴 BLOCKER
    ========================== */
    case "RAISE_BLOCKER": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🚫 BLOCKER RAISED\nReason: ${payload.reason}\nDetails: ${payload.details}`,
      });
      task.isAtRisk = true;
      break;
    }

    /* ==========================
       🟠 NEGOTIATION
    ========================== */
    case "NEGOTIATE": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `🤝 NEGOTIATION REQUEST\nReason: ${payload.reason}\nProposed Deadline: ${payload.suggestedDeadline}`,
      });
      break;
    }

    /* ==========================
       ❌ REJECT TASK (initial)
    ========================== */
    case "REJECT_TASK": {
      await TaskComment.create({
        taskId: task.id,
        userId: user.id,
        message: `❌ TASK REJECTED\nReason: ${payload.reason}`,
      });
      break;
    }
  }
};
