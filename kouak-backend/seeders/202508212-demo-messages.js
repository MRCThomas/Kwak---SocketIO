'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const now = new Date();

    await queryInterface.bulkInsert('Messages', [
      {
        content: 'Bienvenue dans le salon général ! 🎉',
        isDeleted: false,
        userId: 1,
        createdAt: now,
        updatedAt: now
      },
      {
        content: 'Super design ! J\'adore les couleurs utilisées 👍',
        isDeleted: false,
        userId: 2,
        createdAt: now,
        updatedAt: now
      },
    ], {});
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('Messages', null, {});
  }
};