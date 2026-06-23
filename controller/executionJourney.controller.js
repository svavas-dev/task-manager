// controller/executionJourney.controller.js

const executionJourneyService =
  require("../service/executionJourney.service");

exports.getExecutionJourney =
  async (req, res) => {

    try {

      const { projectId } =
        req.params;

      const token =
        req.headers.authorization
          ?.replace(
            "Bearer ",
            ""
          );

      const result =
        await executionJourneyService
          .generateExecutionJourney(
            projectId,
            token
          );

      return res.status(200).json({
        success: true,
        data: result,
      });

    } catch (error) {

      console.error(
        "EXECUTION JOURNEY ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message,
      });
    }
  };