/* ============================================
   TASK WORKFLOW ENGINE (CLEAN + SAFE VERSION)
============================================ */

/* ---------- 1. STATE TRANSITIONS ---------- */

const FLOW = {

  /* ===============================
     INITIAL ASSIGNMENT
  =============================== */
  ASSIGNED: {
    ACCEPT_TASK: "ACCEPTED",
    REJECT_TASK: "REJECTED", // ✅ FIXED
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
      AUTO_DEADLINE_EXPIRE: "MISSED"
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
    AUTO_DEADLINE_EXPIRE: "MISSED",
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
     🔴 REJECTED (NEW - TERMINAL BUT REVIVABLE)
  =============================== */
  REJECTED: {
    REASSIGN_TASK: "ASSIGNED", // Leader edits & reassigns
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


/* ---------- 3. TERMINAL STATE CHECK ---------- */

const TERMINAL_STATES = [
  "COMPLETED",
  "FAILED",
  "MISSED",
];

/* REJECTED is special:
   - terminal for members
   - editable by leader
*/
const SOFT_TERMINAL_STATES = [
  "REJECTED"
];


/* ---------- 4. ENGINE FUNCTION ---------- */

function getNextStatus(currentStatus, action, role, task = null) {

  const current = String(currentStatus).toUpperCase();

  /* 1️⃣ Role validation */
  if (!PERMISSIONS[role]?.includes(action)) {
    throw new Error(`Role ${role} cannot perform ${action}`);
  }

  /* 2️⃣ Prevent illegal transitions from terminal states */
  if (TERMINAL_STATES.includes(current)) {
    throw new Error(`Cannot transition from terminal state: ${current}`);
  }

  /* 3️⃣ State validation */
  const stateActions = FLOW[current];

  if (!stateActions || !(action in stateActions)) {
    throw new Error(
      `Invalid transition: ${action} not allowed when status is ${current}`
    );
  }

  let next = stateActions[action];

  /* 4️⃣ Resolve __PREVIOUS__ safely */
  if (next === "__PREVIOUS__") {
    if (!task || !task.previousStatus) {
      throw new Error("Previous status missing for rollback transition");
    }
    next = task.previousStatus;
  }

  return next;
}


/* ---------- 5. TRANSITION VALIDATOR ---------- */

function canTransition(current, next) {
  const allowedNextStates = Object.values(FLOW[current] || {});
  return allowedNextStates.includes(next);
}


/* ---------- 6. PREVIOUS STATE TRACKER ---------- */

function setPreviousState(task) {
  const interruptStates = [
    "BLOCKER_PENDING_APPROVAL",
    "BLOCKED",
    "NEGOTIATION",
  ];

  if (interruptStates.includes(task.status)) {
    task.previousStatus = task.previousStatus || task.status;
  } else {
    task.previousStatus = task.status;
  }
}


/* ---------- EXPORTS ---------- */

module.exports = {
  getNextStatus,
  canTransition,
  FLOW,
  PERMISSIONS,
  setPreviousState,
  TERMINAL_STATES,
  SOFT_TERMINAL_STATES,
};