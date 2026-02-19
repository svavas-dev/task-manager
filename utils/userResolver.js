const iamService = require("../service/iam.service");

exports.resolveUserNames = async (dataArray, fields, token) => {
  const userIds = [];

  dataArray.forEach((item) => {
    fields.forEach((field) => {
      if (item[field]) {
        userIds.push(item[field]);
      }
    });
  });

  const uniqueIds = [...new Set(userIds)];

  if (uniqueIds.length === 0) return dataArray;

  const users = await iamService.getUsersByIds(uniqueIds, token);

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
