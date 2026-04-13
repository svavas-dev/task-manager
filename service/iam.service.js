const axios = require("axios");

exports.getUsersByIds = async (userIds, token) => {
  try {
    const url = `${process.env.IAM_BASE_URL}/api/teamsprofile/users/bulk`;

    console.log("🌐 IAM REQUEST:", url);
    console.log("📦 Payload:", userIds);

    const response = await axios.post(
      url,
      { userIds },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        timeout: 5000, // 🔥 prevents hanging → no more 504
      }
    );

    console.log("✅ IAM RESPONSE RECEIVED");

    return response.data?.data || [];

  } catch (err) {
    console.error("❌ IAM ERROR:", err.message);

    // 🔥 VERY IMPORTANT: don't break KPI flow
    return [];
  }
};