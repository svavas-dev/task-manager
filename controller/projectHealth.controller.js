// controller/projectHealth.controller.js

const projectHealthService =
  require("../service/projectHealth.service");

exports.getProjectHealth =
  async (req, res) => {

    try {

      const {
        projectId
      } = req.params;

 const token =
  req.headers.authorization
    ?.replace("Bearer ", "");

      const result =
        await projectHealthService
          .calculateProjectHealth(
            projectId,
            token
          );

      return res.status(200).json({
        success: true,
        data: result
      });

    } catch (error) {

      console.error(
        "PROJECT HEALTH ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message
      });
    }
  };