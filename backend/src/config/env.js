const dotenv = require("dotenv");

dotenv.config();

function parseOrigins(raw) {
  if (!raw) return [];
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function parseNumber(raw, fallback) {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const config = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: parseNumber(process.env.PORT, 5000),
  databaseUrl: process.env.DATABASE_URL || "",
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  mlServiceUrl: (process.env.ML_SERVICE_URL || "").replace(/\/+$/, ""),
  mlServiceApiKey: process.env.ML_SERVICE_API_KEY || "",
  mlRequestTimeoutMs: parseNumber(process.env.ML_REQUEST_TIMEOUT_MS, 15000),
  mlTrainTimeoutMs: parseNumber(process.env.ML_TRAIN_TIMEOUT_MS, 120000),
};

function validateRequiredConfig() {
  const missing = [];
  if (!config.databaseUrl) missing.push("DATABASE_URL");
  if (!config.jwtSecret) missing.push("JWT_SECRET");
  if (!config.mlServiceUrl) missing.push("ML_SERVICE_URL");
  if (!config.mlServiceApiKey) missing.push("ML_SERVICE_API_KEY");
  if (config.nodeEnv === "production" && config.corsOrigins.length === 0) {
    missing.push("CORS_ORIGINS");
  }
  return missing;
}

module.exports = {
  config,
  validateRequiredConfig,
};
