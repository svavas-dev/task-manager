const axios = require("axios");

const PIS_BASE_URL = process.env.PIS_BASE_URL;
// should be: http://localhost:4000
console.log("🚨 PIS_BASE_URL IN PRODUCTION:", PIS_BASE_URL);
/* ======================================================
   GET USER ROLE IN PROJECT
====================================================== */
exports.getUserRoleInProject = async (projectId, token) => {
  try {
    console.log("🔎 TOKEN RECEIVED IN SERVICE:", token);
    console.log("🔎 FULL HEADER SENT TO PIS:", `Bearer ${token}`);

    const res = await axios.get(
      `${PIS_BASE_URL}/api/projreg/project/${projectId}/role`,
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
      `${PIS_BASE_URL}/api/charter/project/${projectId}/csfs`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    const csfs = res.data.data || [];

    const exists = csfs.some(csf => csf.id === csfId);

    if (!exists) {
      throw new Error("CSF does not belong to project");
    }

    return true;

  } catch (err) {
    console.error("PIS CSF VALIDATION ERROR:", err.response?.data || err.message);
    throw new Error("CSF validation failed via PIS");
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
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    return res.data.data; // matches your PIS controller response

  } catch (err) {
    console.error(
      "PIS MEMBERS FETCH ERROR:",
      err.response?.data || err.message
    );
    throw new Error("Unable to fetch project members from PIS");
  }
};
