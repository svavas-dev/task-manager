const { Task } = require("../models");

const normalize = (s) => String(s || "").toUpperCase();

const syncParentFromSubtasks = async (parentId) => {
  const parent = await Task.findByPk(parentId);
  if (!parent) return;

  const subtasks = await Task.findAll({
    where: { parentTaskId: parentId },
  });

  if (!subtasks.length) return;

  const parentStatus = normalize(parent.status);
  const statuses = subtasks.map((t) => normalize(t.status));

  /* ==========================================
     🔒 TERMINAL GUARD (CRITICAL)
  ========================================== */
  if (["COMPLETED", "FAILED", "MISSED"].includes(parentStatus)) {
    return; // NEVER override terminal states
  }

  /* ==========================================
     🔒 PROTECTED STATES (PARENT OWNED)
  ========================================== */
  const protectedStates = [
    "BLOCKED",
    "NEGOTIATION",
    "BLOCKER_PENDING_APPROVAL",
  ];

  if (protectedStates.includes(parentStatus)) {
    return; // children cannot override these
  }

  /* ==========================================
     PROGRESS
  ========================================== */
  parent.progress = Math.round(
    subtasks.reduce((s, t) => s + (t.progress || 0), 0) / subtasks.length
  );

  /* ==========================================
     CHILD STATE SIGNALS
  ========================================== */
  const allCompleted = statuses.every((s) => s === "COMPLETED");

  const allSubmittedOrCompleted = statuses.every(
    (s) => s === "SUBMITTED" || s === "COMPLETED"
  );

  const anyWorking = statuses.some((s) =>
    ["IN_PROGRESS", "SUBMITTED"].includes(s)
  );

  const anyAccepted = statuses.some((s) => s === "ACCEPTED");

  /* ==========================================
     STATUS RULES (CONTROLLED)
  ========================================== */

  // ✅ FINAL completion
  if (allCompleted) {
    parent.status = "COMPLETED";
  }

  // ✅ READY FOR REVIEW (THIS WAS MISSING)
  else if (allSubmittedOrCompleted) {
    parent.status = "UNDER_REVIEW";
  }

  // ✅ WORK ACTIVE
  else if (anyWorking) {
    parent.status = "IN_PROGRESS";
  }

  // ✅ ACCEPTED BUT NOT STARTED
  else if (anyAccepted) {
    parent.status = "ACCEPTED";
  }

  // ✅ DEFAULT
  else {
    parent.status = "ASSIGNED";
  }

  /* ==========================================
     RISK
  ========================================== */
  parent.isAtRisk = subtasks.some(
    (t) =>
      t.isAtRisk ||
      ["BLOCKED", "NEGOTIATION", "MISSED"].includes(normalize(t.status))
  );

  await parent.save();
};