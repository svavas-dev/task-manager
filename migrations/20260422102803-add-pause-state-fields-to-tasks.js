'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('tasks', 'previousStatus', {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await queryInterface.addColumn('tasks', 'pauseReasonType', {
      type: Sequelize.ENUM('BLOCKER', 'NEGOTIATION'),
      allowNull: true,
    });

    await queryInterface.addColumn('tasks', 'pauseReasonCode', {
      type: Sequelize.STRING,
      allowNull: true,
    }); 

    await queryInterface.addColumn('tasks', 'pausedAt', {
      type: Sequelize.DATE,
      allowNull: true,
    });

    await queryInterface.addColumn('tasks', 'resumedAt', {
      type: Sequelize.DATE,
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('tasks', 'resumedAt');
    await queryInterface.removeColumn('tasks', 'pausedAt');
    await queryInterface.removeColumn('tasks', 'pauseReasonCode');
    await queryInterface.removeColumn('tasks', 'pauseReasonType');
    await queryInterface.removeColumn('tasks', 'previousStatus');
  },
};