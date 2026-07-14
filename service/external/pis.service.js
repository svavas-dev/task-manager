const axios = require("axios");

const PIS_BASE_URL = process.env.PIS_BASE_URL;
// should be: http://localhost:4000

console.log("🚨 PIS_BASE_URL:", PIS_BASE_URL);

/* ======================================================
   GET USER ROLE IN PROJECT
====================================================== */

exports.getUserRoleInProject = async (projectId, token) => {
  try {
    const res = await axios.get(
      `${PIS_BASE_URL}/api/projreg/project/${projectId}/role`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    return res.data;

  } catch (err) {

    console.error(
      "PIS ROLE FETCH ERROR:",
      err.response?.data || err.message
    );

    throw new Error("Unable to fetch user role from PIS");

  }
};

/* ======================================================
   GET PROJECT TASK TARGETS
====================================================== */

exports.getProjectTaskTargets = async (projectId, token) => {
  try {

    const res = await axios.get(
      `${PIS_BASE_URL}/api/charter/project/${projectId}/task-targets`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    return res.data.data;

  } catch (err) {

    console.error(
      "PIS TASK TARGET FETCH ERROR:",
      err.response?.data || err.message
    );

    throw new Error("Unable to fetch task targets from PIS");

  }
};

/* ======================================================
   VALIDATE TASK TARGET
====================================================== */

exports.validateTaskTarget = async (
  projectId,
  targetId,
  targetType,
  token
) => {

  try {

    const res = await axios.post(
      `${PIS_BASE_URL}/api/charter/task-target/validate`,
      {
        projectId,
        targetId,
        targetType,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    return res.data.valid;

  } catch (err) {

    console.error(
      "PIS TASK TARGET VALIDATION ERROR:",
      err.response?.data || err.message
    );

    throw new Error(
      err.response?.data?.message ||
      "Task target validation failed"
    );

  }
};

/* ======================================================
   GET PROJECT MEMBERS
====================================================== */

exports.getProjectMembers = async (projectId, token) => {
  try {

    const res = await axios.get(
      `${PIS_BASE_URL}/api/projreg/project/${projectId}/members`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    return res.data.data;

  } catch (err) {

    console.error(
      "PIS MEMBERS FETCH ERROR:",
      err.response?.data || err.message
    );

    throw new Error(
      "Unable to fetch project members from PIS"
    );

  }
};