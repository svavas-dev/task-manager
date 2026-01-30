const axios = require("axios");

const PIS_BASE_URL = process.env.PIS_SERVICE_URL; 
// should be: http://localhost:4000

/* ======================================================
   GET USER ROLE IN PROJECT
====================================================== */
exports.getUserRoleInProject = async (projectId, userId, token) => {
  try {
    const res = await axios.get(
      `${PIS_BASE_URL}/api/projreg/project/${projectId}/role/${userId}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    return res.data.role;

  } catch (err) {
    console.error("PIS ROLE FETCH ERROR:", err.response?.data || err.message);
    throw new Error("Unable to fetch user role from PIS");
  }
};


/* ======================================================
   GET PROJECT CSFs
====================================================== */
exports.getProjectCSFs = async (projectId, token) => {
  try {
    const res = await axios.get(
      `${PIS_BASE_URL}/api/charter/project/${projectId}/csfs`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    return res.data.data;

  } catch (err) {
    console.error("PIS CSF FETCH ERROR:", err.response?.data || err.message);
    throw new Error("Unable to fetch CSFs from PIS");
  }
};


/* ======================================================
   VALIDATE CSF BELONGS TO PROJECT
====================================================== */
exports.validateProjectCsf = async (projectId, csfId, token) => {
  try {
    const res = await axios.get(
      `${PIS_BASE_URL}/api/charter/project/${projectId}/csf/${csfId}/validate`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (!res.data.valid) {
      throw new Error("Invalid CSF for this project");
    }

  } catch (err) {
    console.error("PIS CSF VALIDATION ERROR:", err.response?.data || err.message);
    throw new Error("CSF validation failed via PIS");
  }
};
