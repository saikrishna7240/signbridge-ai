const { z } = require("zod");

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

const createGestureSchema = z.object({
  label: z.string().trim().min(1).max(60),
  displayName: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).optional().nullable(),
});

const updateGestureSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(300).optional().nullable(),
  isEnabled: z.boolean().optional(),
});

const updateSampleValiditySchema = z.object({
  isValid: z.boolean(),
});

const startTrainingSchema = z.object({
  nEstimators: z.number().int().min(50).max(500).optional(),
  testSize: z.number().min(0.1).max(0.4).optional(),
});

module.exports = {
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
  createGestureSchema,
  updateGestureSchema,
  updateSampleValiditySchema,
  startTrainingSchema,
};
