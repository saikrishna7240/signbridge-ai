const express = require("express");
const modelController = require("../controllers/modelController");
const { authenticate, authorizeRoles } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate, authorizeRoles("ADMIN"));

router.get("/", modelController.listModels);
router.get("/:id", modelController.getModel);
router.post("/:id/activate", modelController.activateModel);

module.exports = router;
