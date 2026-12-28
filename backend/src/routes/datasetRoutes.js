const express = require("express");
const datasetController = require("../controllers/datasetController");
const { authenticate, authorizeRoles } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const { uploadImage } = require("../middleware/upload");
const { updateSampleValiditySchema } = require("../validators/schemas");

const router = express.Router();

router.use(authenticate, authorizeRoles("ADMIN"));

router.get("/summary", datasetController.getSummary);
router.get("/samples", datasetController.listSamples);
router.post(
  "/samples/collect",
  uploadImage.single("file"),
  datasetController.collectSample
);
router.patch(
  "/samples/:id",
  validateBody(updateSampleValiditySchema),
  datasetController.updateSampleValidity
);
router.delete("/samples/:id", datasetController.deleteSample);

module.exports = router;
