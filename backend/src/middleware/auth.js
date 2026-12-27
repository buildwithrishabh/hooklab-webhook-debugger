import { verifyAccessToken } from '../lib/jwt.js';
import { createError } from '../lib/errors.js';
import { User } from '../modules/auth/user.model.js';

// ================= AUTHENTICATE & AUTHORIZE =================
export function createAuthMiddleware({ env }) {
  const authenticate = async (req, _res, next) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : null;

      if (!token) {
        return next(createError.unauthorized('Access token is required'));
      }

      const decoded = verifyAccessToken(token, env.JWT_ACCESS_SECRET);
      const user = await User.findById(decoded.sub).select('-passwordHash').exec();

      if (!user) {
        return next(createError.unauthorized('User account no longer exists'));
      }

      if (user.isSuspended) {
        return next(createError.forbidden('Account is suspended'));
      }

      req.user = {
        id: String(user.id ?? user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        isSuspended: user.isSuspended,
      };

      return next();
    } catch (error) {
      if (
        error?.name === 'JsonWebTokenError' ||
        error?.name === 'TokenExpiredError'
      ) {
        return next(createError.unauthorized('Invalid or expired access token'));
      }
      return next(error);
    }
  };

  const authorize =
    (...allowedRoles) =>
    (req, _res, next) => {
      if (!req.user) {
        return next(createError.unauthorized('Authentication required'));
      }

      if (!allowedRoles.includes(req.user.role)) {
        return next(createError.forbidden('Insufficient permissions'));
      }

      return next();
    };

  return { authenticate, authorize };
}
