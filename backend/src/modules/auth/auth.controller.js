import bcrypt from 'bcryptjs';
import { getEnv } from '../../config/env.js';
import { generateOpaqueToken, hashToken } from '../../lib/crypto.js';
import { signAccessToken } from '../../lib/jwt.js';
import { createError } from '../../lib/errors.js';
import { User } from './user.model.js';
import { RefreshToken } from './refreshToken.model.js';

const BCRYPT_ROUNDS = 12;
const REFRESH_COOKIE_NAME = 'refreshToken';

// Strip sensitive fields before returning user data
function serializeUser(user) {
  return {
    id: String(user.id ?? user._id),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

// Refresh cookie scoped to /api/v1/auth; HttpOnly blocks JS access
function getRefreshCookieOptions() {
  const env = getEnv();
  const sameSite = env.COOKIE_SAME_SITE || 'lax';
  const isProduction = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction || sameSite === 'none',
    sameSite,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    path: '/api/v1/auth',
  };
}

// Must match set-cookie attributes (path/sameSite/secure) to clear properly
function getClearCookieOptions() {
  const env = getEnv();
  const sameSite = env.COOKIE_SAME_SITE || 'lax';
  const isProduction = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction || sameSite === 'none',
    sameSite,
    path: '/api/v1/auth',
  };
}

// Issues JWT access token, stores hashed refresh token, and sets cookie
async function issueSession(res, user) {
  const env = getEnv();
  const accessToken = signAccessToken(
    user,
    env.JWT_ACCESS_SECRET,
    env.JWT_ACCESS_EXPIRES_IN
  );

  // Store only SHA-256 hash in DB; send raw token via cookie
  const rawRefreshToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = new Date(
    Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
  );

  await RefreshToken.create({
    userId: user.id ?? user._id,
    tokenHash,
    expiresAt,
    revokedAt: null,
    replacedByTokenHash: null,
  });

  res.cookie(REFRESH_COOKIE_NAME, rawRefreshToken, getRefreshCookieOptions());

  return { accessToken, tokenHash };
}

// ================= REGISTER =================
export const register = async (req, res, next) => {
    try {
      const { name, email, password } = req.body;
      const normalizedEmail = email.trim().toLowerCase();

      const existingUser = await User.findOne({ email: normalizedEmail }).exec();
      if (existingUser) {
        return next(createError.conflict('Email is already registered'));
      }

      const salt = await bcrypt.genSalt(BCRYPT_ROUNDS);
      const passwordHash = await bcrypt.hash(password, salt);

      // Force default role and status server-side
      const user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: 'user',
        isSuspended: false,
      });

      const { accessToken } = await issueSession(res, user);

      return res.status(201).json({
        success: true,
        data: {
          user: serializeUser(user),
          accessToken,
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= LOGIN =================
export const login = async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const normalizedEmail = email.trim().toLowerCase();

      const user = await User.findOne({ email: normalizedEmail }).exec();
      // Generic error message prevents email enumeration
      if (!user) {
        return next(createError.unauthorized('Invalid email or password'));
      }

      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        return next(createError.unauthorized('Invalid email or password'));
      }

      if (user.isSuspended) {
        return next(createError.forbidden('Account is suspended'));
      }

      await User.findByIdAndUpdate(
        user.id ?? user._id,
        { lastLoginAt: new Date() },
        { new: true }
      ).exec();

      const { accessToken } = await issueSession(res, user);

      return res.status(200).json({
        success: true,
        data: {
          user: serializeUser(user),
          accessToken,
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= REFRESH =================
export const refresh = async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
      if (!rawToken) {
        return next(createError.unauthorized('Refresh token is missing'));
      }

      const tokenHash = hashToken(rawToken);
      const storedToken = await RefreshToken.findOne({ tokenHash }).exec();

      if (!storedToken) {
        res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        return next(createError.unauthorized('Invalid refresh token'));
      }

      // Reuse detection: revoked token presented again -> revoke entire user session family
      if (storedToken.revokedAt) {
        await RefreshToken.updateMany(
          { userId: storedToken.userId, revokedAt: null },
          { revokedAt: new Date() }
        ).exec();
        res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        return next(
          createError.unauthorized(
            'Refresh token reuse detected. All sessions revoked.'
          )
        );
      }

      if (new Date(storedToken.expiresAt).getTime() <= Date.now()) {
        await RefreshToken.findOneAndUpdate(
          { tokenHash, revokedAt: null },
          { revokedAt: new Date(), replacedByTokenHash: null },
          { new: true }
        ).exec();
        res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        return next(createError.unauthorized('Refresh token expired'));
      }

      const user = await User.findById(storedToken.userId)
        .select('-passwordHash')
        .exec();
      if (!user) {
        await RefreshToken.findOneAndUpdate(
          { tokenHash, revokedAt: null },
          { revokedAt: new Date(), replacedByTokenHash: null },
          { new: true }
        ).exec();
        res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        return next(createError.unauthorized('User account no longer exists'));
      }

      if (user.isSuspended) {
        await RefreshToken.updateMany(
          { userId: user.id ?? user._id, revokedAt: null },
          { revokedAt: new Date() }
        ).exec();
        res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        return next(createError.forbidden('Account is suspended'));
      }

      // Rotate token: issue new session and revoke the old token
      const { accessToken, tokenHash: newTokenHash } = await issueSession(
        res,
        user
      );
      await RefreshToken.findOneAndUpdate(
        { tokenHash, revokedAt: null },
        { revokedAt: new Date(), replacedByTokenHash: newTokenHash },
        { new: true }
      ).exec();

      return res.status(200).json({
        success: true,
        data: {
          user: serializeUser(user),
          accessToken,
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= LOGOUT =================
export const logout = async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];

      if (rawToken) {
        const tokenHash = hashToken(rawToken);
        await RefreshToken.findOneAndUpdate(
          { tokenHash, revokedAt: null },
          { revokedAt: new Date(), replacedByTokenHash: null },
          { new: true }
        ).exec();
      }

      res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());

      return res.status(200).json({
        success: true,
        data: { loggedOut: true },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= GET ME =================
export const getMe = async (req, res, next) => {
    try {
      const user = await User.findById(req.user.id).select('-passwordHash').exec();
      if (!user) {
        return next(createError.notFound('User not found'));
      }

      return res.status(200).json({
        success: true,
        data: {
          user: serializeUser(user),
        },
      });
    } catch (error) {
      return next(error);
    }
  };
