const prisma = require("../config/prisma");
const mlClient = require("./mlClient");
const datasetService = require("./datasetService");
const AppError = require("../utils/AppError");
const { EXPECTED_FEATURE_COUNT } = require("../utils/datasetValidator");

let activeBackgroundJobId = null;

function buildDatasetVersion() {
  const iso = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
  return `ds-${iso}`;
}

async function getNextModelVersion() {
  const models = await prisma.modelVersion.findMany({
    select: { version: true },
    orderBy: { createdAt: "desc" },
  });

  let maxPatch = 0;
  for (const m of models) {
    const match = /^v1\.0\.(\d+)$/.exec(m.version);
    if (match) {
      maxPatch = Math.max(maxPatch, Number(match[1]));
    }
  }
  return `v1.0.${maxPatch + 1}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startTraining({ adminId, nEstimators = 250, testSize = 0.2 }) {
  if (activeBackgroundJobId) {
    throw new AppError(
      409,
      "A training job is already in progress. Please wait for it to finish.",
      "TRAINING_IN_PROGRESS"
    );
  }

  const runningInDb = await prisma.trainingJob.findFirst({
    where: { status: { in: ["QUEUED", "RUNNING"] } },
  });

  if (runningInDb) {
    throw new AppError(
      409,
      "A training job is already running in the queue.",
      "TRAINING_IN_PROGRESS"
    );
  }

  const summary = await datasetService.getDatasetSummary();
  if (!summary.validation.isValid) {
    throw new AppError(
      400,
      summary.validation.errors.join(" "),
      "INVALID_DATASET",
      summary.validation
    );
  }

  const validSamples = await prisma.datasetSample.findMany({
    where: {
      isValid: true,
      featureCount: EXPECTED_FEATURE_COUNT,
      gesture: { isEnabled: true },
    },
    select: {
      sampleKey: true,
      gesture: { select: { label: true } },
    },
  });

  const classDistribution = {};
  const sampleRefs = validSamples.map((s) => {
    classDistribution[s.gesture.label] =
      (classDistribution[s.gesture.label] || 0) + 1;
    return {
      sample_key: s.sampleKey,
      label: s.gesture.label,
    };
  });

  const datasetVersion = buildDatasetVersion();
  const targetModelVersion = await getNextModelVersion();
  const parameters = {
    algorithm: "RandomForestClassifier",
    n_estimators: nEstimators,
    test_size: testSize,
    random_state: 42,
    class_weight: "balanced",
    stratify: true,
  };

  const job = await prisma.trainingJob.create({
    data: {
      status: "QUEUED",
      triggeredById: adminId,
      datasetVersion,
      totalSamples: sampleRefs.length,
      gestureCount: Object.keys(classDistribution).length,
      classDistribution,
      parameters,
      logs: `Job queued for model ${targetModelVersion} using dataset ${datasetVersion} (${sampleRefs.length} samples across ${Object.keys(classDistribution).length} classes).`,
    },
  });

  activeBackgroundJobId = job.id;

  // Run training asynchronously so HTTP request returns immediately
  setImmediate(() => {
    executeTrainingInBackground({
      jobId: job.id,
      adminId,
      targetModelVersion,
      datasetVersion,
      sampleRefs,
      parameters,
    });
  });

  return {
    job,
    targetModelVersion,
    warnings: summary.validation.warnings,
  };
}

async function executeTrainingInBackground({
  jobId,
  targetModelVersion,
  datasetVersion,
  sampleRefs,
  parameters,
}) {
  try {
    await prisma.trainingJob.update({
      where: { id: jobId },
      data: {
        status: "RUNNING",
        logs: `[${new Date().toISOString()}] Submitting training job ${jobId} to Python ML service...`,
      },
    });

    await mlClient.startTrainingJob({
      job_id: jobId,
      version: targetModelVersion,
      dataset_version: datasetVersion,
      samples: sampleRefs,
      n_estimators: parameters.n_estimators,
      test_size: parameters.test_size,
      random_state: parameters.random_state,
    });

    const deadline = Date.now() + 10 * 60 * 1000; // 10 minutes max
    let mlStatus = null;

    while (Date.now() < deadline) {
      await sleep(1500);
      mlStatus = await mlClient.getTrainingStatus(jobId);

      if (mlStatus.status === "COMPLETED" || mlStatus.status === "FAILED") {
        break;
      }
    }

    if (!mlStatus || (mlStatus.status !== "COMPLETED" && mlStatus.status !== "FAILED")) {
      throw new Error("Training job timed out waiting for Python ML service");
    }

    if (mlStatus.status === "FAILED") {
      throw new Error(mlStatus.error || "ML training failed");
    }

    const result = mlStatus.result;
    if (!result || typeof result.accuracy !== "number" || !result.artifact_path) {
      throw new Error("ML service returned incomplete training metrics");
    }

    await prisma.$transaction(async (tx) => {
      await tx.modelVersion.create({
        data: {
          version: result.version,
          artifactPath: result.artifact_path,
          labelsPath: result.labels_path,
          labels: result.labels,
          datasetVersion,
          sampleCount: result.sample_count,
          classCount: result.class_count,
          accuracy: result.accuracy,
          precision: result.precision,
          recall: result.recall,
          f1Score: result.f1_score,
          classificationReport: result.classification_report,
          confusionMatrix: result.confusion_matrix,
          isActive: false,
          isBaseline: false,
          trainingJobId: jobId,
        },
      });

      await tx.trainingJob.update({
        where: { id: jobId },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          logs: result.logs || `Completed training ${result.version} with accuracy ${(result.accuracy * 100).toFixed(2)}%.`,
        },
      });
    });
  } catch (err) {
    await prisma.trainingJob.update({
      where: { id: jobId },
      data: {
        status: "FAILED",
        completedAt: new Date(),
        errorMessage: err.message || "Training job failed unexpectedly",
        logs: `[${new Date().toISOString()}] FAILED: ${err.message}`,
      },
    }).catch((dbErr) => {
      console.error("[Training Job Failure Update Error]", dbErr);
    });
  } finally {
    if (activeBackgroundJobId === jobId) {
      activeBackgroundJobId = null;
    }
  }
}

async function listTrainingJobs(limit = 30) {
  return prisma.trainingJob.findMany({
    take: limit,
    orderBy: { startedAt: "desc" },
    include: {
      triggeredBy: {
        select: { id: true, name: true, email: true },
      },
      modelVersion: {
        select: {
          id: true,
          version: true,
          accuracy: true,
          precision: true,
          recall: true,
          f1Score: true,
          isActive: true,
        },
      },
    },
  });
}

async function getTrainingJob(jobId) {
  const job = await prisma.trainingJob.findUnique({
    where: { id: jobId },
    include: {
      triggeredBy: {
        select: { id: true, name: true, email: true },
      },
      modelVersion: true,
    },
  });

  if (!job) {
    throw new AppError(404, "Training job not found", "TRAINING_JOB_NOT_FOUND");
  }
  return job;
}

module.exports = {
  startTraining,
  listTrainingJobs,
  getTrainingJob,
};
