const express = require("express");
const recognitionController = require("../controllers/recognitionController");
const { optionalAuthenticate } = require("../middleware/auth");
const { uploadImage } = require("../middleware/upload");

const router = express.Router();

router.get("/signs", recognitionController.getAvailableSigns);
router.post(
  "/predict",
  optionalAuthenticate,
  uploadImage.single("file"),
  recognitionController.predictSign
);

module.exports = router;
