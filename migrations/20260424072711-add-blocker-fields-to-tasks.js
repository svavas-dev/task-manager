module.exports = {
  async up(queryInterface, Sequelize) {

    await queryInterface.addColumn("tasks", "blockerType", {
      type: Sequelize.STRING,
      allowNull: true
    });

    await queryInterface.addColumn("tasks", "blockedByTaskId", {
      type: Sequelize.INTEGER,
      allowNull: true
    });

    await queryInterface.addColumn("tasks", "missingRequirements", {
      type: Sequelize.JSON,
      allowNull: true
    });

    await queryInterface.addColumn("tasks", "externalDependencyName", {
      type: Sequelize.STRING,
      allowNull: true
    });

    await queryInterface.addColumn("tasks", "externalDependencyEta", {
      type: Sequelize.DATE,
      allowNull: true
    });

  },

  async down(queryInterface) {
    await queryInterface.removeColumn("tasks", "blockerType");
    await queryInterface.removeColumn("tasks", "blockedByTaskId");
    await queryInterface.removeColumn("tasks", "missingRequirements");
    await queryInterface.removeColumn("tasks", "externalDependencyName");
    await queryInterface.removeColumn("tasks", "externalDependencyEta");
  }
};