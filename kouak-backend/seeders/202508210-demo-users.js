'use strict';

const bcrypt = require('bcrypt');

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const defaultPasswordHash = await bcrypt.hash('password123', 10);
    
    const now = new Date();

    await queryInterface.bulkInsert('Users', [
      {
        username: 'admin',
        email: 'admin@example.com',
        password: defaultPasswordHash,
        isOnline: false,
        createdAt: now,
        updatedAt: now
      },
      {
        username: 'moderator',
        email: 'moderator@example.com',
        password: defaultPasswordHash,
        isOnline: false,
        createdAt: now,
        updatedAt: now
      },
      {
        username: 'support',
        email: 'support@example.com',
        password: defaultPasswordHash,
        isOnline: false,
        createdAt: now,
        updatedAt: now
      },
      {
        username: 'alice',
        email: 'alice@example.com',
        password: defaultPasswordHash,
        isOnline: false,
        createdAt: now,
        updatedAt: now
      },
      {
        username: 'bob',
        email: 'bob@example.com',
        password: defaultPasswordHash,
        isOnline: false,
        createdAt: now,
        updatedAt: now
      },
    ], {});
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('Users', null, {});
  }
};