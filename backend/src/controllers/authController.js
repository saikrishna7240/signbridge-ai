const authService = require("../services/authService");
const asyncHandler = require("../utils/asyncHandler");

const adminLogin = asyncHandler(async (req, res) => {
  const result = await authService.loginUser({
    ...req.body,
    requiredRole: "ADMIN",
  });
  res.status(200).json({ success: true, data: result });
});

const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getProfile(req.user.id);
  res.status(200).json({ success: true, data: { user } });
});

const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.user.id, req.body);
  res.status(200).json({ success: true, data: { user } });
});

const updatePassword = asyncHandler(async (req, res) => {
  await authService.changePassword(req.user.id, req.body);
  res.status(200).json({
    success: true,
    message: "Password updated successfully",
  });
});

module.exports = {
  adminLogin,
  getMe,
  updateMe,
  updatePassword,
};
