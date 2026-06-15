// controller/projectRisk.controller.js

const projectRiskService =
  require("../service/projectRisk.service");

exports.getProjectRisk =
  async (req, res) => {

    try {

      const {
        projectId
      } = req.params;

   const token =
  req.headers.authorization
    ?.replace("Bearer ", "");

      const result =
        await projectRiskService
          .calculateProjectRisk(
            projectId,
            token
          );

      return res.status(200).json({
        success: true,
        data: result
      });

    } catch (error) {

      console.error(
        "PROJECT RISK ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message
      });
    }
  };