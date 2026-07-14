"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {

    // Add new columns
    await queryInterface.addColumn(
      "tasks",
      "targetId",
      {
        type: Sequelize.UUID,
        allowNull: true,
      }
    );

    await queryInterface.addColumn(
      "tasks",
      "targetType",
      {
        type: Sequelize.ENUM(
          "KRA",
          "SUB_KRA"
        ),
        allowNull: true,
      }
    );

    // Remove old column
    await queryInterface.removeColumn(
      "tasks",
      "csfId"
    );

    // Make new columns mandatory
    await queryInterface.changeColumn(
      "tasks",
      "targetId",
      {
        type: Sequelize.UUID,
        allowNull: false,
      }
    );

    await queryInterface.changeColumn(
      "tasks",
      "targetType",
      {
        type: Sequelize.ENUM(
          "KRA",
          "SUB_KRA"
        ),
        allowNull: false,
      }
    );

  },

  async down(queryInterface, Sequelize) {

    await queryInterface.addColumn(
      "tasks",
      "csfId",
      {
        type: Sequelize.STRING,
        allowNull: false,
      }
    );

    await queryInterface.removeColumn(
      "tasks",
      "targetId"
    );

    await queryInterface.removeColumn(
      "tasks",
      "targetType"
    );

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_tasks_targetType";'
    );

  },
};