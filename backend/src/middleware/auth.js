const jwt = require("jsonwebtoken");
const { config } = require("../config/env");
const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");

function extractBearerToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
}

async function authenticate(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
    }

    if (!config.jwtSecret) {
      return next(
        new AppError(500, "Server authentication configuration error", "CONFIG_ERROR")
      );
    }

    const payload = jwt.verify(token, config.jwtSecret);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    if (!user || !user.isActive) {
      return next(
        new AppError(401, "Invalid or inactive user account", "UNAUTHORIZED")
      );
    }

    req.user = user;
    return next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return next(new AppError(401, "Session expired. Please log in again.", "TOKEN_EXPIRED"));
    }
    return next(new AppError(401, "Invalid authentication token", "INVALID_TOKEN"));
  }
}

async function optionalAuthenticate(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) return next();
  return authenticate(req, _res, next);
}

function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          403,
          "You do not have permission to perform this action",
          "FORBIDDEN"
        )
      );
    }
    return next();
  };
}

module.exports = {
  authenticate,
  optionalAuthenticate,
  authorizeRoles,
};
