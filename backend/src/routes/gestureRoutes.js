const express = require("express");
const gestureController = require("../controllers/gestureController");
const { authenticate, authorizeRoles } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const {
  createGestureSchema,
  updateGestureSchema,
} = require("../validators/schemas");

const router = express.Router();

router.use(authenticate, authorizeRoles("ADMIN"));

router.get("/", gestureController.listGestures);
router.post("/", validateBody(createGestureSchema), gestureController.createGesture);
router.patch("/:id", validateBody(updateGestureSchema), gestureController.updateGesture);
router.delete("/:id", gestureController.deleteGesture);

module.exports = router;
