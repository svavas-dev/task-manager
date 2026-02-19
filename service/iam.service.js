const axios = require("axios");

exports.getUsersByIds = async (userIds, token) => {
  const response = await axios.post(
    `${process.env.IAM_BASE_URL}/api/teamsprofile/users/bulk`,
    { userIds },
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  return response.data.data;
};
