const express = require("express");
const healthRoutes = require("./healthRoutes");
const authRoutes = require("./authRoutes");
const recognitionRoutes = require("./recognitionRoutes");
const historyRoutes = require("./historyRoutes");
const gestureRoutes = require("./gestureRoutes");
const datasetRoutes = require("./datasetRoutes");
const trainingRoutes = require("./trainingRoutes");
const modelRoutes = require("./modelRoutes");
const adminRoutes = require("./adminRoutes");

const router = express.Router();

router.use(healthRoutes);
router.use("/api/auth", authRoutes);
router.use("/api", recognitionRoutes);
router.use("/api/history", historyRoutes);
router.use("/api/admin", adminRoutes);
router.use("/api/admin/gestures", gestureRoutes);
router.use("/api/admin/dataset", datasetRoutes);
router.use("/api/admin/training", trainingRoutes);
router.use("/api/admin/models", modelRoutes);

module.exports = router;
