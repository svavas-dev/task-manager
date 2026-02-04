/* ============================================
   TASK WORKFLOW ENGINE
============================================ */

/* ---------- 1. STATE TRANSITIONS ---------- */
const FLOW = {
  ASSIGNED: {
    ACCEPT_TASK: "ACCEPTED",
    REJECT_TASK: "BLOCKED",
    NEGOTIATE: "NEGOTIATION",
    AUTO_DEADLINE_EXPIRE: "FAILED",
  },

  ACCEPTED: {
    START_WORK: "IN_PROGRESS",
    RAISE_BLOCKER: "BLOCKED",
    NEGOTIATE: "NEGOTIATION",
  },

  IN_PROGRESS: {
    SUBMIT_WORK: "UNDER_REVIEW",
    RAISE_BLOCKER: "BLOCKED",
    NEGOTIATE: "NEGOTIATION",
    AUTO_DEADLINE_EXPIRE: "MISSED",
  },

  UNDER_REVIEW: {
    APPROVE_WORK: "COMPLETED",
    REJECT_WORK: "IN_PROGRESS",
  },

  BLOCKED: {
    RESOLVE_BLOCKER: "ASSIGNED",
    AUTO_DEADLINE_EXPIRE: "FAILED",
  },

  NEGOTIATION: {
    APPROVE_NEGOTIATION: "ASSIGNED",
  },
};


/* ---------- 2. ROLE PERMISSIONS ---------- */
const PERMISSIONS = {
  TEAM_MEMBER: [
    "ACCEPT_TASK",
    "REJECT_TASK",
    "START_WORK",
    "SUBMIT_WORK",
    "RAISE_BLOCKER",
    "NEGOTIATE",
  ],

  TEAM_LEAD: [
    "APPROVE_WORK",
    "REJECT_WORK",
    "RESOLVE_BLOCKER",
    "APPROVE_NEGOTIATION",
    "REASSIGN_TASK",
  ],

  SYSTEM: ["AUTO_DEADLINE_EXPIRE"],
};


/* ---------- 3. ENGINE FUNCTION ---------- */
function getNextStatus(currentStatus, action, role) {
  // 1️⃣ Check role permission
  if (!PERMISSIONS[role]?.includes(action)) {
    throw new Error(`Role ${role} cannot perform ${action}`);
  }

  // 2️⃣ Check valid transition
  const stateActions = FLOW[currentStatus];

  if (!stateActions || !stateActions[action]) {
    throw new Error(
      `Invalid transition: ${action} not allowed when status is ${currentStatus}`
    );
  }

  // 3️⃣ Return next state
  return stateActions[action];
}
exports.canTransition = (current, next) => {
  const allowedNextStates = Object.values(FLOW[current] || {});
  return allowedNextStates.includes(next);
};


module.exports = { getNextStatus };
