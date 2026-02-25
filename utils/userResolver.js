const iamService = require("../service/iam.service");

exports.resolveUserNames = async (dataArray, fields, token) => {
  // ✅ Safety guards
  if (!Array.isArray(dataArray) || dataArray.length === 0) {
    return dataArray;
  }

  // 🔥 FIX: ensure fields is always an array
  if (!Array.isArray(fields)) {
    fields = [fields];
  }

  const userIds = [];

  dataArray.forEach((item) => {
    fields.forEach((field) => {
      if (item && item[field]) {
        userIds.push(item[field]);
      }
    });
  });

  const uniqueIds = [...new Set(userIds)];

  if (uniqueIds.length === 0) return dataArray;

  let users = [];

  try {
    users = await iamService.getUsersByIds(uniqueIds, token);
  } catch (err) {
    console.error("IAM resolve failed:", err.message);
    return dataArray; // graceful fallback
  }

  const userMap = {};

  users.forEach((user) => {
    userMap[user.userId] = user.name;
  });

  return dataArray.map((item) => {
    const enriched = { ...item };

    fields.forEach((field) => {
      if (item[field]) {
        enriched[field] = userMap[item[field]] || "Unknown";
      }
    });

    return enriched;
  });
};