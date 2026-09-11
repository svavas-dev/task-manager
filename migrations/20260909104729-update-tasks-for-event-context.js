"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    // PIS projectId can now be NULL for EVENT tasks
    await queryInterface.changeColumn("tasks", "projectId", {
      type: Sequelize.STRING,
      allowNull: true,
      defaultValue: null,
    });

    // PIS targetId can now be NULL for EVENT tasks
    await queryInterface.changeColumn("tasks", "targetId", {
      type: Sequelize.UUID,
      allowNull: true,
      defaultValue: null,
    });

    // PIS targetType can now be NULL for EVENT tasks
    await queryInterface.changeColumn("tasks", "targetType", {
      type: Sequelize.ENUM("KRA", "SUB_KRA"),
      allowNull: true,
      defaultValue: null,
    });

    // EVENT / Hackathon ID
    await queryInterface.addColumn("tasks", "eventId", {
      type: Sequelize.STRING,
      allowNull: true,
      defaultValue: null,
    });

    // EVENT / Hackathon Team ID
    await queryInterface.addColumn("tasks", "teamId", {
      type: Sequelize.STRING,
      allowNull: true,
      defaultValue: null,
    });

    // Identifies PIS vs EVENT task
    await queryInterface.addColumn("tasks", "context", {
      type: Sequelize.ENUM("PIS", "EVENT"),
      allowNull: false,
      defaultValue: "PIS",
    });
  },

  async down(queryInterface, Sequelize) {
    // Remove EVENT fields
    await queryInterface.removeColumn("tasks", "context");
    await queryInterface.removeColumn("tasks", "teamId");
    await queryInterface.removeColumn("tasks", "eventId");

    // Restore original PIS constraints
    await queryInterface.changeColumn("tasks", "projectId", {
      type: Sequelize.STRING,
      allowNull: false,
    });

    await queryInterface.changeColumn("tasks", "targetId", {
      type: Sequelize.UUID,
      allowNull: false,
    });

    await queryInterface.changeColumn("tasks", "targetType", {
      type: Sequelize.ENUM("KRA", "SUB_KRA"),
      allowNull: false,
    });
  },
};