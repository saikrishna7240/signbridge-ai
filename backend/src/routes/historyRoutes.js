const express = require("express");
const historyController = require("../controllers/historyController");
const { optionalAuthenticate } = require("../middleware/auth");

const router = express.Router();

router.use(optionalAuthenticate);
router.get("/", historyController.listHistory);
router.delete("/", historyController.clearHistory);

module.exports = router;
