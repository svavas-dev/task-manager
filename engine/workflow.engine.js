/* ============================================
   TASK WORKFLOW ENGINE (UPDATED BLOCKER QUEUE VERSION)
============================================ */

/* ---------- 1. STATE TRANSITIONS ---------- */

const FLOW = {

  /* ===============================
     INITIAL ASSIGNMENT
  =============================== */
  ASSIGNED: {
    ACCEPT_TASK: "ACCEPTED",
    REJECT_TASK: "BLOCKED",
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
    RAISE_BLOCKER: "BLOCKER_PENDING_APPROVAL",
    REASSIGN_TASK: "ASSIGNED",
  },

  /* ===============================
     ACTIVE WORK STATE
  =============================== */
  IN_PROGRESS: {
    SUBMIT_WORK: "SUBMITTED",
    MARK_AS_DONE: "UNDER_REVIEW",
    NEGOTIATE: "NEGOTIATION",
    RAISE_BLOCKER: "BLOCKER_PENDING_APPROVAL",
    REASSIGN_TASK: "ASSIGNED",
    AUTO_DEADLINE_EXPIRE: "MISSED",
  },

  /* ===============================
     SUBTASK WAITING POST SUBMISSION
  =============================== */
  SUBMITTED: {
    REOPEN_TASK: "IN_PROGRESS",
    AUTO_DEADLINE_EXPIRE: "MISSED"
  },

  /* ===============================
     REVIEW PHASE
  =============================== */
  UNDER_REVIEW: {
    APPROVE_WORK: "COMPLETED",
    REJECT_WORK: "IN_PROGRESS",
    REASSIGN_TASK: "IN_PROGRESS",
  },

  /* ===============================
     BLOCKER WAITING LEADER APPROVAL
  =============================== */
  BLOCKER_PENDING_APPROVAL: {
    APPROVE_BLOCKER: "BLOCKED",
    REJECT_BLOCKER: "__PREVIOUS__",
  },

  /* ===============================
     BLOCKED STATE
  =============================== */
  BLOCKED: {
    RESOLVE_BLOCKER: "__PREVIOUS__",
    AUTO_DEADLINE_EXPIRE: "FAILED",
  },

  /* ===============================
     NEGOTIATION
  =============================== */
  NEGOTIATION: {
    RESOLVE_NEGOTIATION: "__PREVIOUS__",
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

  MEMBER: [
    "ACCEPT_TASK",
    "REJECT_TASK",
    "START_WORK",
    "SUBMIT_WORK",
    "MARK_AS_DONE",
    "RAISE_BLOCKER",
    "NEGOTIATE",
  ],

  LEADER: [
    "APPROVE_WORK",
    "REJECT_WORK",
    "APPROVE_BLOCKER",
    "REJECT_BLOCKER",
    "RESOLVE_BLOCKER",
    "REASSIGN_TASK",
    "RESOLVE_NEGOTIATION",
    "REOPEN_TASK",
  ],

  SYSTEM: [
    "AUTO_DEADLINE_EXPIRE",
    "RESOLVE_BLOCKER",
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

  if (!stateActions || !(action in stateActions)) {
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


module.exports = { getNextStatus, FLOW };