const express = require("express");
const adminController = require("../controllers/adminController");
const { authenticate, authorizeRoles } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate, authorizeRoles("ADMIN"));

router.get("/overview", adminController.getOverview);

module.exports = router;
