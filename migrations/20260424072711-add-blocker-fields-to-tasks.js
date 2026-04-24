module.exports = {
  async up(queryInterface, Sequelize) {

    await queryInterface.addColumn("Tasks", "blockerType", {
      type: Sequelize.STRING,
      allowNull: true
    });

    await queryInterface.addColumn("Tasks", "blockedByTaskId", {
      type: Sequelize.INTEGER,
      allowNull: true
    });

    await queryInterface.addColumn("Tasks", "missingRequirements", {
      type: Sequelize.JSON,
      allowNull: true
    });

    await queryInterface.addColumn("Tasks", "externalDependencyName", {
      type: Sequelize.STRING,
      allowNull: true
    });

    await queryInterface.addColumn("Tasks", "externalDependencyEta", {
      type: Sequelize.DATE,
      allowNull: true
    });

  },

  async down(queryInterface) {
    await queryInterface.removeColumn("Tasks", "blockerType");
    await queryInterface.removeColumn("Tasks", "blockedByTaskId");
    await queryInterface.removeColumn("Tasks", "missingRequirements");
    await queryInterface.removeColumn("Tasks", "externalDependencyName");
    await queryInterface.removeColumn("Tasks", "externalDependencyEta");
  }
};