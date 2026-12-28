const { config, validateRequiredConfig } = require("./config/env");
const prisma = require("./config/prisma");
const { createApp } = require("./app");

async function startServer() {
  const missing = validateRequiredConfig();
  if (missing.length > 0 && config.nodeEnv === "production") {
    console.error(
      `[Startup Error] Missing required environment variables: ${missing.join(", ")}`
    );
    process.exit(1);
  } else if (missing.length > 0) {
    console.warn(
      `[Startup Warning] Unset environment variables: ${missing.join(", ")}`
    );
  }

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`SignBridge Express API listening on port ${config.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

startServer();
