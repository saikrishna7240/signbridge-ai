const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const request = require("supertest");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret-for-unit-suite";
process.env.ML_SERVICE_URL = "http://127.0.0.1:59999";
process.env.ML_SERVICE_API_KEY = "test-ml-key";

const { createApp } = require("../src/app");
const prisma = require("../src/config/prisma");
const {
  validateDatasetReadiness,
  validateFeatureVector,
} = require("../src/utils/datasetValidator");

function makeToken(role = "USER", id = "user-1") {
  return jwt.sign(
    { sub: id, email: `${role.toLowerCase()}@example.com`, role },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
}

test("Dataset readiness validator blocks insufficient classes and samples", () => {
  const oneClass = validateDatasetReadiness([
    { label: "hello", isEnabled: true, validSamples: 50, invalidSamples: 0 },
  ]);
  assert.equal(oneClass.isValid, false);
  assert.ok(oneClass.errors.some((e) => e.includes("At least 2")));

  const tooFewSamples = validateDatasetReadiness([
    { label: "hello", isEnabled: true, validSamples: 15, invalidSamples: 0 },
    { label: "yes", isEnabled: true, validSamples: 4, invalidSamples: 1 },
  ]);
  assert.equal(tooFewSamples.isValid, false);
  assert.ok(tooFewSamples.errors.some((e) => e.includes("yes (4/10)")));
});

test("Dataset readiness validator detects class imbalance and passes valid data", () => {
  const result = validateDatasetReadiness([
    { label: "hello", isEnabled: true, validSamples: 150, invalidSamples: 0 },
    { label: "yes", isEnabled: true, validSamples: 20, invalidSamples: 0 },
  ]);
  assert.equal(result.isValid, true);
  assert.equal(result.totalValidSamples, 170);
  assert.ok(result.warnings.some((w) => w.includes("Class imbalance")));
});

test("Feature vector validator strictly enforces 63 finite numeric features", () => {
  assert.equal(validateFeatureVector(new Array(63).fill(0.1)), true);
  assert.equal(validateFeatureVector(new Array(62).fill(0.1)), false);
  const withNaN = new Array(63).fill(0.1);
  withNaN[10] = Number.NaN;
  assert.equal(validateFeatureVector(withNaN), false);
});

test("Public user recognition & history work without login while admin routes enforce RBAC", async () => {
  const origUserFind = prisma.user.findUnique;
  const origHistoryFind = prisma.recognitionHistory.findMany;

  prisma.user.findUnique = async ({ where }) => ({
    id: where.id,
    name: "Test Account",
    email: "test@example.com",
    role: where.id === "admin-1" ? "ADMIN" : "USER",
    isActive: true,
    createdAt: new Date(),
  });
  prisma.recognitionHistory.findMany = async () => [
    { id: "h1", sign: "hello", confidence: 0.92, modelVersion: "v1.0.0", createdAt: new Date() },
  ];

  try {
    const app = createApp();

    // Public user can fetch history without login
    const publicHistory = await request(app).get("/api/history");
    assert.equal(publicHistory.status, 200);
    assert.equal(publicHistory.body.items.length, 1);

    // Public user can hit /api/predict without login (returns 503 only because ML service is offline)
    const publicPredict = await request(app)
      .post("/api/predict")
      .attach("file", Buffer.from([0xff, 0xd8, 0xff]), {
        filename: "frame.jpg",
        contentType: "image/jpeg",
      });
    assert.equal(publicPredict.status, 503);
    assert.equal(publicPredict.body.error.code, "ML_SERVICE_UNAVAILABLE");

    // Missing file on /api/predict returns 400
    const missingFileRes = await request(app).post("/api/predict");
    assert.equal(missingFileRes.status, 400);
    assert.equal(missingFileRes.body.error.code, "MISSING_FILE");

    // Unauthenticated access to admin routes returns 401
    const noAuthAdmin = await request(app).get("/api/admin/overview");
    assert.equal(noAuthAdmin.status, 401);

    // Non-ADMIN role cannot access admin endpoints (403)
    const userToken = makeToken("USER", "user-1");
    const userOnAdmin = await request(app)
      .get("/api/admin/overview")
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(userOnAdmin.status, 403);

    const userOnTrain = await request(app)
      .post("/api/admin/training/start")
      .set("Authorization", `Bearer ${userToken}`)
      .send({});
    assert.equal(userOnTrain.status, 403);
  } finally {
    prisma.user.findUnique = origUserFind;
    prisma.recognitionHistory.findMany = origHistoryFind;
  }
});

test("Admin login rejects non-ADMIN accounts and wrong passwords", async () => {
  const originalFindUnique = prisma.user.findUnique;
  const hash = await bcrypt.hash("CorrectPass123!", 10);

  prisma.user.findUnique = async ({ where }) => {
    if (where.email === "user@example.com") {
      return {
        id: "u1",
        name: "Regular User",
        email: "user@example.com",
        passwordHash: hash,
        role: "USER",
        isActive: true,
      };
    }
    return null;
  };

  try {
    const app = createApp();
    const resUserOnAdminLogin = await request(app)
      .post("/api/auth/admin/login")
      .send({ email: "user@example.com", password: "CorrectPass123!" });
    assert.equal(resUserOnAdminLogin.status, 403);
    assert.equal(resUserOnAdminLogin.body.error.code, "ADMIN_REQUIRED");

    const resBadPassword = await request(app)
      .post("/api/auth/admin/login")
      .send({ email: "user@example.com", password: "WrongPassword" });
    assert.equal(resBadPassword.status, 401);
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test("Safe gesture deletion and model/training failure guards", async () => {
  const origUserFind = prisma.user.findUnique;
  const origGestureFind = prisma.gesture.findUnique;
  const origTrainingFind = prisma.trainingJob.findFirst;
  const origModelFind = prisma.modelVersion.findUnique;

  prisma.user.findUnique = async ({ where }) => ({
    id: where.id,
    name: "Admin",
    email: "admin@example.com",
    role: "ADMIN",
    isActive: true,
    createdAt: new Date(),
  });

  prisma.gesture.findUnique = async ({ where }) => ({
    id: where.id,
    label: "hello",
    isCore: true,
    _count: { samples: 150 },
  });

  prisma.trainingJob.findFirst = async () => ({
    id: "job-running",
    status: "RUNNING",
  });

  prisma.modelVersion.findUnique = async ({ where }) => ({
    id: where.id,
    version: "v1.0.1",
    artifactPath: "models/model_v1.0.1.joblib",
    labelsPath: "models/labels_v1.0.1.json",
  });

  try {
    const app = createApp();
    const adminToken = makeToken("ADMIN", "admin-1");

    const delCore = await request(app)
      .delete("/api/admin/gestures/g-hello")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delCore.status, 409);
    assert.equal(delCore.body.error.code, "CORE_GESTURE_PROTECTED");

    const concurrentTrain = await request(app)
      .post("/api/admin/training/start")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    assert.equal(concurrentTrain.status, 409);
    assert.equal(concurrentTrain.body.error.code, "TRAINING_IN_PROGRESS");

    const activateUnavailable = await request(app)
      .post("/api/admin/models/m-1/activate")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(activateUnavailable.status, 503);
    assert.equal(activateUnavailable.body.error.code, "ML_SERVICE_UNAVAILABLE");
  } finally {
    prisma.user.findUnique = origUserFind;
    prisma.gesture.findUnique = origGestureFind;
    prisma.trainingJob.findFirst = origTrainingFind;
    prisma.modelVersion.findUnique = origModelFind;
  }
});
