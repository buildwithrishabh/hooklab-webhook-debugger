import jwt from 'jsonwebtoken';

const ALLOWED_ALGORITHM = 'HS256';

// ================= ACCESS TOKENS =================
export function signAccessToken(user, secret, expiresIn = '15m') {
  return jwt.sign(
    {
      sub: String(user.id ?? user._id),
      role: user.role,
    },
    secret,
    {
      algorithm: ALLOWED_ALGORITHM,
      expiresIn,
    }
  );
}

export function verifyAccessToken(token, secret) {
  return jwt.verify(token, secret, {
    algorithms: [ALLOWED_ALGORITHM],
  });
}
