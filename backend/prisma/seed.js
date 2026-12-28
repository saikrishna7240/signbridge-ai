const fs = require("fs");
const path = require("path");
const bcrypt = require("bcrypt");
const dotenv = require("dotenv");
const { PrismaClient } = require("@prisma/client");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const prisma = new PrismaClient();

const CORE_LABELS = new Set(["hello", "thank_you", "yes", "no", "help"]);

const DISPLAY_NAMES = {
  I: "I",
  bye: "Bye",
  good_morning: "Good Morning",
  good_night: "Good Night",
  hello: "Hello",
  help: "Help",
  no: "No",
  please: "Please",
  sorry: "Sorry",
  thank_you: "Thank You",
  yes: "Yes",
  you: "You",
};

function formatDisplayName(label) {
  if (DISPLAY_NAMES[label]) return DISPLAY_NAMES[label];
  return label
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL || "admin@signbridge.local")
    .trim()
    .toLowerCase();
  const name = (process.env.SEED_ADMIN_NAME || "SignBridge Admin").trim();
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!password) {
    throw new Error(
      "SEED_ADMIN_PASSWORD must be set in environment variables before running seed"
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return existing;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  return prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      role: "ADMIN",
    },
  });
}

async function seedGesturesAndDataset(adminId) {
  const baselineDir = path.resolve(__dirname, "baseline");
  const labelsPath = path.join(baselineDir, "labels_v1.0.0.json");
  const manifestPath = path.join(baselineDir, "seed_manifest.json");

  let labels = Array.from(CORE_LABELS);
  if (fs.existsSync(labelsPath)) {
    labels = JSON.parse(fs.readFileSync(labelsPath, "utf-8"));
  }

  const gestureByLabel = new Map();
  for (const label of labels) {
    const gesture = await prisma.gesture.upsert({
      where: { label },
      update: {
        isCore: CORE_LABELS.has(label),
      },
      create: {
        label,
        displayName: formatDisplayName(label),
        description: `Preserved baseline sign class (${label})`,
        isEnabled: true,
        isCore: CORE_LABELS.has(label),
      },
    });
    gestureByLabel.set(label, gesture);
  }

  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    const rowsToCreate = [];

    for (const item of manifest) {
      const gesture = gestureByLabel.get(item.label);
      if (!gesture) continue;

      rowsToCreate.push({
        sampleKey: item.sampleKey,
        gestureId: gesture.id,
        source: "SEED_CSV",
        featureCount: 63,
        isValid: true,
        collectedById: adminId,
      });
    }

    if (rowsToCreate.length > 0) {
      await prisma.datasetSample.createMany({
        data: rowsToCreate,
        skipDuplicates: true,
      });
    }
    console.log(`Seeded ${rowsToCreate.length} dataset sample metadata records.`);
  }

  return gestureByLabel;
}

async function seedBaselineModel(adminId) {
  const existing = await prisma.modelVersion.findUnique({
    where: { version: "v1.0.0" },
  });
  if (existing) return existing;

  const baselineDir = path.resolve(__dirname, "baseline");
  const metricsPath = path.join(baselineDir, "metrics_v1.0.0.json");

  if (!fs.existsSync(metricsPath)) {
    console.log("Baseline metrics_v1.0.0.json not found; skipping baseline model record.");
    return null;
  }

  const metrics = JSON.parse(fs.readFileSync(metricsPath, "utf-8"));
  const anyActive = await prisma.modelVersion.findFirst({
    where: { isActive: true },
  });

  return prisma.modelVersion.create({
    data: {
      version: "v1.0.0",
      artifactPath: "models/model_v1.0.0.joblib",
      labelsPath: "models/labels_v1.0.0.json",
      labels: metrics.labels,
      datasetVersion: "ds-baseline-initial",
      sampleCount: metrics.sample_count,
      classCount: metrics.class_count,
      accuracy: metrics.accuracy,
      precision: metrics.precision,
      recall: metrics.recall,
      f1Score: metrics.f1_score,
      classificationReport: metrics.classification_report,
      confusionMatrix: metrics.confusion_matrix,
      isActive: !anyActive,
      isBaseline: true,
      activatedById: !anyActive ? adminId : null,
      activatedAt: !anyActive ? new Date() : null,
    },
  });
}

async function seedLegacyHistory(gestureByLabel) {
  const existingCount = await prisma.recognitionHistory.count();
  if (existingCount > 0) return;

  const legacyPath = path.resolve(__dirname, "baseline", "legacy_history.json");
  if (!fs.existsSync(legacyPath)) return;

  const legacyRows = JSON.parse(fs.readFileSync(legacyPath, "utf-8"));
  const records = legacyRows.map((row) => ({
    sign: row.sign,
    confidence: row.confidence,
    gestureId: gestureByLabel.get(row.sign)?.id || null,
    modelVersion: "v1.0.0",
    createdAt: row.created_at
      ? new Date(row.created_at.replace(" ", "T") + "Z")
      : new Date(),
  }));

  if (records.length > 0) {
    await prisma.recognitionHistory.createMany({ data: records });
    console.log(`Migrated ${records.length} legacy recognition history records.`);
  }
}

async function main() {
  const admin = await seedAdmin();
  const gestureByLabel = await seedGesturesAndDataset(admin.id);
  await seedBaselineModel(admin.id);
  await seedLegacyHistory(gestureByLabel);
  console.log("SignBridge AI PostgreSQL seed completed.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
