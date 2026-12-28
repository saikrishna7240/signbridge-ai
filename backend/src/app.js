const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { config } = require("./config/env");
const routes = require("./routes");
const AppError = require("./utils/AppError");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

function createApp() {
  const app = express();

  app.set("trust proxy", 1);

  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        if (config.nodeEnv !== "production" && config.corsOrigins.length === 0) {
          return callback(null, true);
        }
        return callback(new AppError(403, "Origin not allowed by CORS", "CORS_FORBIDDEN"));
      },
      credentials: true,
    })
  );

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many authentication requests. Please try again shortly.",
      },
    },
  });

  app.use("/api/auth", authLimiter);

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      name: "SignBridge AI API",
      version: "2.0.0",
      health: "/health",
    });
  });

  app.use(routes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
