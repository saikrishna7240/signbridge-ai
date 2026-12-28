const axios = require("axios");
const FormData = require("form-data");
const { config } = require("../config/env");
const AppError = require("../utils/AppError");

function createHeaders(extra = {}) {
  return {
    "X-Service-Key": config.mlServiceApiKey,
    ...extra,
  };
}

function handleMlError(err, fallbackMessage = "ML service request failed") {
  if (err instanceof AppError) {
    return err;
  }

  if (err.response) {
    const status = err.response.status;
    const detail =
      err.response.data?.detail ||
      err.response.data?.message ||
      fallbackMessage;

    if (status === 422) {
      return new AppError(422, detail, "NO_HAND_DETECTED");
    }
    if (status === 400) {
      return new AppError(400, detail, "ML_BAD_REQUEST");
    }
    if (status === 401 || status === 403) {
      return new AppError(
        502,
        "Internal ML service authentication failed",
        "ML_AUTH_ERROR"
      );
    }
    if (status === 503) {
      return new AppError(503, detail, "ML_MODEL_UNAVAILABLE");
    }
    return new AppError(502, detail, "ML_SERVICE_ERROR");
  }

  if (err.code === "ECONNABORTED") {
    return new AppError(504, "ML service request timed out", "ML_TIMEOUT");
  }

  return new AppError(
    503,
    "Python ML microservice is unavailable. Please ensure the ML service is running.",
    "ML_SERVICE_UNAVAILABLE"
  );
}

async function checkHealth() {
  try {
    const response = await axios.get(`${config.mlServiceUrl}/internal/health`, {
      headers: createHeaders(),
      timeout: config.mlRequestTimeoutMs,
    });
    return response.data;
  } catch (err) {
    throw handleMlError(err, "ML service health check failed");
  }
}

async function extractLandmarks(imageBuffer, filename = "frame.jpg", mimetype = "image/jpeg") {
  try {
    const form = new FormData();
    form.append("file", imageBuffer, { filename, contentType: mimetype });

    const response = await axios.post(
      `${config.mlServiceUrl}/internal/landmarks`,
      form,
      {
        headers: createHeaders(form.getHeaders()),
        timeout: config.mlRequestTimeoutMs,
        maxBodyLength: Infinity,
      }
    );
    return response.data;
  } catch (err) {
    throw handleMlError(err, "Landmark extraction failed");
  }
}

async function predictImage(imageBuffer, filename = "frame.jpg", mimetype = "image/jpeg") {
  try {
    const form = new FormData();
    form.append("file", imageBuffer, { filename, contentType: mimetype });

    const response = await axios.post(
      `${config.mlServiceUrl}/internal/predict`,
      form,
      {
        headers: createHeaders(form.getHeaders()),
        timeout: config.mlRequestTimeoutMs,
        maxBodyLength: Infinity,
      }
    );
    return response.data;
  } catch (err) {
    throw handleMlError(err, "Sign prediction failed");
  }
}

async function saveSampleToStore({ sampleKey, label, features }) {
  try {
    const response = await axios.post(
      `${config.mlServiceUrl}/internal/dataset/samples`,
      { sample_key: sampleKey, label, features },
      {
        headers: createHeaders({ "Content-Type": "application/json" }),
        timeout: config.mlRequestTimeoutMs,
      }
    );
    return response.data;
  } catch (err) {
    throw handleMlError(err, "Failed to persist sample features");
  }
}

async function deleteSampleFromStore(sampleKey) {
  try {
    const response = await axios.delete(
      `${config.mlServiceUrl}/internal/dataset/samples/${encodeURIComponent(sampleKey)}`,
      {
        headers: createHeaders(),
        timeout: config.mlRequestTimeoutMs,
      }
    );
    return response.data;
  } catch (err) {
    throw handleMlError(err, "Failed to remove sample features from storage");
  }
}

async function startTrainingJob(payload) {
  try {
    const response = await axios.post(
      `${config.mlServiceUrl}/internal/train`,
      payload,
      {
        headers: createHeaders({ "Content-Type": "application/json" }),
        timeout: config.mlRequestTimeoutMs,
      }
    );
    return response.data;
  } catch (err) {
    throw handleMlError(err, "Failed to start ML training job");
  }
}

async function getTrainingStatus(jobId) {
  try {
    const response = await axios.get(
      `${config.mlServiceUrl}/internal/train/${encodeURIComponent(jobId)}`,
      {
        headers: createHeaders(),
        timeout: config.mlRequestTimeoutMs,
      }
    );
    return response.data;
  } catch (err) {
    throw handleMlError(err, "Failed to query ML training status");
  }
}

async function activateModelVersion({ version, artifactPath, labelsPath }) {
  try {
    const response = await axios.post(
      `${config.mlServiceUrl}/internal/models/activate`,
      {
        version,
        artifact_path: artifactPath,
        labels_path: labelsPath,
      },
      {
        headers: createHeaders({ "Content-Type": "application/json" }),
        timeout: config.mlRequestTimeoutMs,
      }
    );
    return response.data;
  } catch (err) {
    throw handleMlError(err, "Failed to activate ML model version");
  }
}

module.exports = {
  checkHealth,
  extractLandmarks,
  predictImage,
  saveSampleToStore,
  deleteSampleFromStore,
  startTrainingJob,
  getTrainingStatus,
  activateModelVersion,
};
