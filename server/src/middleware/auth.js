import { verifyToken } from '../utils/crypto.js';

/**
 * Extract Bearer token from Authorization header or query string (for SSE EventSource).
 */
export function extractToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  if (typeof req.query?.token === 'string' && req.query.token.length > 0) {
    return req.query.token;
  }
  return null;
}

/**
 * Require a valid signed JWT and load the live user record from SQLite.
 */
export function createAuthMiddleware(db) {
  const findUser = db.prepare(
    'SELECT id, name, email, phone, role, city, encrypted_safety_profile, created_at FROM users WHERE id = ?'
  );
  const touchUser = db.prepare("UPDATE users SET last_active_at = datetime('now') WHERE id = ?");

  function authenticate(req, res, next) {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const payload = verifyToken(token);
    if (!payload || !payload.sub) {
      return res.status(401).json({ error: 'Invalid or expired session token' });
    }
    const user = findUser.get(payload.sub);
    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists' });
    }
    touchUser.run(user.id);
    req.user = user;
    next();
  }

  function requireRole(...roles) {
    return (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({
          error: `Access denied. Required role: ${roles.join(' or ')}`
        });
      }
      next();
    };
  }

  return { authenticate, requireRole };
}
