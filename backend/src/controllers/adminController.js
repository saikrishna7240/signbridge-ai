const adminService = require("../services/adminService");
const asyncHandler = require("../utils/asyncHandler");

const getOverview = asyncHandler(async (_req, res) => {
  const overview = await adminService.getOverviewStats();
  res.status(200).json({ success: true, data: overview });
});

module.exports = {
  getOverview,
};
