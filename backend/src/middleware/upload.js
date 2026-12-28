const multer = require("multer");
const AppError = require("../utils/AppError");

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new AppError(
          400,
          "Unsupported image format. Upload JPEG, PNG, or WebP.",
          "INVALID_FILE_TYPE"
        )
      );
    }
    return cb(null, true);
  },
});

module.exports = {
  uploadImage,
};
