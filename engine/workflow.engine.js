/* ============================================
   TASK WORKFLOW ENGINE (ENTERPRISE VERSION)
============================================ */

/* ---------- 1. STATE TRANSITIONS ---------- */

const FLOW = {

  /* ===============================
     INITIAL ASSIGNMENT
  =============================== */
  ASSIGNED: {
    ACCEPT_TASK: "ACCEPTED",
    REJECT_TASK: "BLOCKED",           // optional semantic choice
    NEGOTIATE: "NEGOTIATION",
    REASSIGN_TASK: "ASSIGNED",
    AUTO_DEADLINE_EXPIRE: "FAILED",
  },

  /* ===============================
     ACCEPTED BUT NOT STARTED
  =============================== */
  ACCEPTED: {
    START_WORK: "IN_PROGRESS",
    NEGOTIATE: "NEGOTIATION",
    RAISE_BLOCKER: "BLOCKED",
    REASSIGN_TASK: "ASSIGNED",
  },

  /* ===============================
     ACTIVE WORK STATE
  =============================== */
  IN_PROGRESS: {
    SUBMIT_WORK: "SUBMITTED",
    MARK_AS_DONE: "UNDER_REVIEW",     // parent-level
    NEGOTIATE: "NEGOTIATION",
    RAISE_BLOCKER: "BLOCKED",
    REASSIGN_TASK: "ASSIGNED",        // mid-work reassignment resets ownership
    AUTO_DEADLINE_EXPIRE: "MISSED",
  },

  /* ===============================
     SUBTASK WAITING POST SUBMISSION
  =============================== */
  SUBMITTED: {
    REOPEN_TASK: "IN_PROGRESS",
  },

  /* ===============================
     REVIEW PHASE (PARENT)
  =============================== */
  UNDER_REVIEW: {
    APPROVE_WORK: "COMPLETED",
    REJECT_WORK: "IN_PROGRESS",       // rework
    REASSIGN_TASK: "IN_PROGRESS",     // rework by another assignee
  },

  /* ===============================
     BLOCKED STATE
  =============================== */
  BLOCKED: {
    RESOLVE_BLOCKER: "ASSIGNED",
    AUTO_DEADLINE_EXPIRE: "FAILED",
  },

  /* ===============================
     NEGOTIATION STATE
  =============================== */
  NEGOTIATION: {
    RESOLVE_NEGOTIATION: "ASSIGNED",  // triggered after edit
    REASSIGN_TASK: "ASSIGNED",
  },

  /* ===============================
     TERMINAL STATES
  =============================== */
  MISSED: {},
  FAILED: {},
  COMPLETED: {},
};


/* ---------- 2. ROLE PERMISSIONS ---------- */

const PERMISSIONS = {

  TEAM_MEMBER: [
    "ACCEPT_TASK",
    "REJECT_TASK",
    "START_WORK",
    "SUBMIT_WORK",
    "MARK_AS_DONE",
    "RAISE_BLOCKER",
    "NEGOTIATE",
  ],

  TEAM_LEAD: [
    "APPROVE_WORK",
    "REJECT_WORK",
    "RESOLVE_BLOCKER",
    "REASSIGN_TASK",
    "RESOLVE_NEGOTIATION",
    "REOPEN_TASK",
  ],

  SYSTEM: [
    "AUTO_DEADLINE_EXPIRE",
  ],
};


/* ---------- 3. ENGINE FUNCTION ---------- */

function getNextStatus(currentStatus, action, role) {

  // 1️⃣ Role validation
  if (!PERMISSIONS[role]?.includes(action)) {
    throw new Error(`Role ${role} cannot perform ${action}`);
  }

  // 2️⃣ State validation
  const stateActions = FLOW[currentStatus];

  if (!stateActions || !stateActions[action]) {
    throw new Error(
      `Invalid transition: ${action} not allowed when status is ${currentStatus}`
    );
  }

  // 3️⃣ Return next state
  return stateActions[action];
}


/* ---------- 4. TRANSITION VALIDATOR ---------- */

exports.canTransition = (current, next) => {
  const allowedNextStates = Object.values(FLOW[current] || {});
  return allowedNextStates.includes(next);
};


module.exports = { getNextStatus };
