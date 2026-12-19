const crypto = require('crypto');
const User = require('../models/User');
const Project = require('../models/Project');
const OutputFile = require('../models/OutputFile');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} = require('../utils/jwt');

function setRefreshCookie(res, refreshToken, rememberMe = true) {
  const isProd = env.nodeEnv === 'production';
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: rememberMe ? 7 * 24 * 60 * 60 * 1000 : undefined,
  });
}

exports.register = async (req, res, next) => {
  try {
    const { username, email, password } = req.body;
    const existing = await User.findOne({
      $or: [{ email: email.toLowerCase() }, { username }],
    });
    if (existing) {
      return next(
        new AppError(
          existing.email === email.toLowerCase()
            ? 'An account with this email already exists.'
            : 'This username is already taken.',
          409,
          'USER_EXISTS'
        )
      );
    }

    const passwordHash = await User.hashPassword(password);
    const user = await User.create({
      username,
      email: email.toLowerCase(),
      passwordHash,
    });

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    user.refreshTokens = [refreshToken];
    await user.save();

    setRefreshCookie(res, refreshToken, true);

    res.status(201).json({
      success: true,
      accessToken,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { identifier, password, rememberMe = true } = req.body;
    const normalized = String(identifier || '').trim();

    const user = await User.findOne({
      $or: [{ email: normalized.toLowerCase() }, { username: normalized }],
    }).select('+passwordHash +refreshTokens');

    if (!user) {
      return next(new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS'));
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return next(new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS'));
    }

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);

    user.refreshTokens = [...(user.refreshTokens || []).slice(-4), refreshToken];
    await user.save();

    setRefreshCookie(res, refreshToken, rememberMe);

    res.json({
      success: true,
      accessToken,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
};

exports.refreshToken = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!token) {
      return next(new AppError('Refresh token missing.', 401, 'REFRESH_MISSING'));
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(token);
    } catch (_) {
      return next(new AppError('Invalid or expired refresh token.', 401, 'REFRESH_INVALID'));
    }

    const user = await User.findById(decoded.sub).select('+refreshTokens');
    if (!user || !(user.refreshTokens || []).includes(token)) {
      return next(new AppError('Refresh token revoked.', 401, 'REFRESH_REVOKED'));
    }

    const newAccessToken = signAccessToken(user);
    const newRefreshToken = signRefreshToken(user);

    user.refreshTokens = user.refreshTokens.filter((t) => t !== token).concat(newRefreshToken);
    await user.save();

    setRefreshCookie(res, newRefreshToken, true);

    res.json({
      success: true,
      accessToken: newAccessToken,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
};

exports.logout = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken;
    if (token && req.user) {
      await User.updateOne(
        { _id: req.user._id },
        { $pull: { refreshTokens: token } }
      );
    }

    res.clearCookie('refreshToken');
    res.json({ success: true, message: 'Logged out successfully.' });
  } catch (err) {
    next(err);
  }
};

exports.getMe = async (req, res, next) => {
  try {
    const [projectCount, outputAgg] = await Promise.all([
      Project.countDocuments({ userId: req.user._id }),
      OutputFile.aggregate([
        { $match: { userId: req.user._id } },
        { $group: { _id: null, totalBytes: { $sum: '$fileSize' } } },
      ]),
    ]);

    const projectAgg = await Project.aggregate([
      { $match: { userId: req.user._id } },
      { $group: { _id: null, totalBytes: { $sum: '$fileSize' } } },
    ]);

    const storageUsedBytes =
      (outputAgg[0]?.totalBytes || 0) + (projectAgg[0]?.totalBytes || 0);

    res.json({
      success: true,
      user: req.user.toSafeJSON(),
      stats: {
        projectCount,
        storageUsedBytes,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const { username, currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+passwordHash');

    if (username && username !== user.username) {
      const taken = await User.findOne({ username, _id: { $ne: user._id } });
      if (taken) {
        return next(new AppError('Username is already taken.', 409, 'USERNAME_TAKEN'));
      }
      user.username = username.trim();
    }

    if (newPassword) {
      if (!currentPassword) {
        return next(new AppError('Current password is required to set a new password.', 400, 'CURRENT_PASSWORD_REQUIRED'));
      }
      const ok = await user.comparePassword(currentPassword);
      if (!ok) {
        return next(new AppError('Current password is incorrect.', 401, 'INVALID_PASSWORD'));
      }
      user.passwordHash = await User.hashPassword(newPassword);
    }

    await user.save();
    res.json({ success: true, user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() }).select(
      '+resetPasswordToken +resetPasswordExpires'
    );

    if (!user) {
      return res.json({
        success: true,
        message: 'If an account with that email exists, a reset token has been generated.',
      });
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
    await user.save();

    res.json({
      success: true,
      message: 'Password reset token generated. Valid for 30 minutes.',
      ...(env.nodeEnv !== 'production' ? { resetToken: rawToken } : {}),
    });
  } catch (err) {
    next(err);
  }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() },
    }).select('+passwordHash +resetPasswordToken +resetPasswordExpires +refreshTokens');

    if (!user) {
      return next(new AppError('Reset token is invalid or has expired.', 400, 'INVALID_RESET_TOKEN'));
    }

    user.passwordHash = await User.hashPassword(password);
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    user.refreshTokens = [];
    await user.save();

    res.json({
      success: true,
      message: 'Password has been reset successfully. Please log in.',
    });
  } catch (err) {
    next(err);
  }
};
