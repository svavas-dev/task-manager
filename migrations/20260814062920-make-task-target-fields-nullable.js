'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn('tasks', 'targetId', {
      type: Sequelize.UUID,
      allowNull: true,
      defaultValue: null,
    });

    await queryInterface.changeColumn('tasks', 'targetType', {
      type: Sequelize.ENUM(
        'KRA',
        'SUB_KRA'
      ),
      allowNull: true,
      defaultValue: null,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn('tasks', 'targetId', {
      type: Sequelize.UUID,
      allowNull: false,
    });

    await queryInterface.changeColumn('tasks', 'targetType', {
      type: Sequelize.ENUM(
        'KRA',
        'SUB_KRA'
      ),
      allowNull: false,
    });
  },
};