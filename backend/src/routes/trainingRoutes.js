const express = require("express");
const trainingController = require("../controllers/trainingController");
const { authenticate, authorizeRoles } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const { startTrainingSchema } = require("../validators/schemas");

const router = express.Router();

router.use(authenticate, authorizeRoles("ADMIN"));

router.post("/start", validateBody(startTrainingSchema), trainingController.startTraining);
router.get("/jobs", trainingController.listJobs);
router.get("/jobs/:id", trainingController.getJob);

module.exports = router;
