"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable("tasks");

    // Delete test data (safe since you've said this is test data)
    await queryInterface.sequelize.query("DELETE FROM tasks;");

    // Add targetId if missing
    if (!table.targetId) {
      await queryInterface.addColumn("tasks", "targetId", {
        type: Sequelize.UUID,
        allowNull: true,
      });
    }

    // Add targetType if missing
    if (!table.targetType) {
      await queryInterface.addColumn("tasks", "targetType", {
        type: Sequelize.ENUM("KRA", "SUB_KRA"),
        allowNull: true,
      });
    }

    // Remove csfId if it still exists
    if (table.csfId) {
      await queryInterface.removeColumn("tasks", "csfId");
    }

    // Refresh schema
    const updatedTable = await queryInterface.describeTable("tasks");

    // Make targetId NOT NULL
    if (updatedTable.targetId.allowNull) {
      await queryInterface.changeColumn("tasks", "targetId", {
        type: Sequelize.UUID,
        allowNull: false,
      });
    }

    // Make targetType NOT NULL
    if (updatedTable.targetType.allowNull) {
      await queryInterface.changeColumn("tasks", "targetType", {
        type: Sequelize.ENUM("KRA", "SUB_KRA"),
        allowNull: false,
      });
    }
  },

  async down(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable("tasks");

    if (!table.csfId) {
      await queryInterface.addColumn("tasks", "csfId", {
        type: Sequelize.STRING,
        allowNull: true,
      });
    }

    if (table.targetId) {
      await queryInterface.removeColumn("tasks", "targetId");
    }

    if (table.targetType) {
      await queryInterface.removeColumn("tasks", "targetType");
    }
  },
};