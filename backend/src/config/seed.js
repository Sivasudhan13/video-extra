const User = require('../models/User');

const DEFAULT_DEMO_USER = {
  username: 'demo',
  email: 'demo@luminastudio.app',
  password: 'Studio@1234',
  role: 'user',
};

async function seedDefaultUser() {
  try {
    const existing = await User.findOne({
      $or: [{ email: DEFAULT_DEMO_USER.email }, { username: DEFAULT_DEMO_USER.username }],
    });

    if (!existing) {
      const passwordHash = await User.hashPassword(DEFAULT_DEMO_USER.password);
      await User.create({
        username: DEFAULT_DEMO_USER.username,
        email: DEFAULT_DEMO_USER.email,
        passwordHash,
        role: DEFAULT_DEMO_USER.role,
      });
      console.log(`[Seed] Default demo user created (${DEFAULT_DEMO_USER.email})`);
    }
  } catch (err) {
    console.warn('[Seed] Could not seed default user:', err.message);
  }
}

module.exports = {
  seedDefaultUser,
  DEFAULT_DEMO_USER,
};
