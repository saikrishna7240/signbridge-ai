const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const prisma = require("../config/prisma");
const { config } = require("../config/env");
const AppError = require("../utils/AppError");

const BCRYPT_ROUNDS = 12;

function signAccessToken(user) {
  if (!config.jwtSecret) {
    throw new AppError(
      500,
      "JWT_SECRET is not configured on the server",
      "CONFIG_ERROR"
    );
  }

  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

async function registerUser({ name, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (existing) {
    throw new AppError(409, "An account with this email already exists", "EMAIL_EXISTS");
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: "USER",
    },
  });

  const token = signAccessToken(user);
  return { user: sanitizeUser(user), token };
}

async function loginUser({ email, password, requiredRole = null }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!user) {
    throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }

  if (!user.isActive) {
    throw new AppError(403, "This account has been disabled", "ACCOUNT_DISABLED");
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }

  if (requiredRole && user.role !== requiredRole) {
    throw new AppError(
      403,
      "Administrator privileges are required for this portal",
      "ADMIN_REQUIRED"
    );
  }

  const token = signAccessToken(user);
  return { user: sanitizeUser(user), token };
}

async function getProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });
  if (!user) {
    throw new AppError(404, "User account not found", "USER_NOT_FOUND");
  }
  return sanitizeUser(user);
}

async function updateProfile(userId, { name }) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { name: name.trim() },
  });
  return sanitizeUser(user);
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, "User account not found", "USER_NOT_FOUND");
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new AppError(400, "Current password is incorrect", "INVALID_PASSWORD");
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  });
}

module.exports = {
  loginUser,
  getProfile,
  updateProfile,
  changePassword,
};
