const express = require("express");
const authController = require("../controllers/authController");
const { authenticate, authorizeRoles } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const {
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
} = require("../validators/schemas");

const router = express.Router();

// Admin-only authentication
router.post("/admin/login", validateBody(loginSchema), authController.adminLogin);
router.get("/me", authenticate, authorizeRoles("ADMIN"), authController.getMe);
router.patch(
  "/me",
  authenticate,
  authorizeRoles("ADMIN"),
  validateBody(updateProfileSchema),
  authController.updateMe
);
router.patch(
  "/me/password",
  authenticate,
  authorizeRoles("ADMIN"),
  validateBody(changePasswordSchema),
  authController.updatePassword
);

module.exports = router;
