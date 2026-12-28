const historyService = require("../services/historyService");
const asyncHandler = require("../utils/asyncHandler");

const listHistory = asyncHandler(async (req, res) => {
  const { limit, scope } = req.query;
  const items = await historyService.getHistory({
    userId: req.user?.id || null,
    role: req.user?.role || null,
    limit,
    scope,
  });

  res.status(200).json({
    success: true,
    items,
  });
});

const clearHistory = asyncHandler(async (req, res) => {
  const result = await historyService.clearHistory({
    userId: req.user?.id || null,
  });
  res.status(200).json({
    success: true,
    message: "Recognition history has been cleared",
    ...result,
  });
});

module.exports = {
  listHistory,
  clearHistory,
};
