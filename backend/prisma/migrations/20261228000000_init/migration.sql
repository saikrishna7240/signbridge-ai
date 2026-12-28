-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "SampleSource" AS ENUM ('SEED_CSV', 'ADMIN_WEBCAM');

-- CreateEnum
CREATE TYPE "TrainingStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestures" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "description" TEXT,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "is_core" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gestures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dataset_samples" (
    "id" TEXT NOT NULL,
    "sample_key" TEXT NOT NULL,
    "gesture_id" TEXT NOT NULL,
    "source" "SampleSource" NOT NULL DEFAULT 'ADMIN_WEBCAM',
    "feature_count" INTEGER NOT NULL DEFAULT 63,
    "scale_norm" DOUBLE PRECISION,
    "is_valid" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "collected_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dataset_samples_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_jobs" (
    "id" TEXT NOT NULL,
    "status" "TrainingStatus" NOT NULL DEFAULT 'QUEUED',
    "triggered_by_id" TEXT,
    "dataset_version" TEXT NOT NULL,
    "total_samples" INTEGER NOT NULL,
    "gesture_count" INTEGER NOT NULL,
    "class_distribution" JSONB NOT NULL,
    "parameters" JSONB NOT NULL,
    "logs" TEXT,
    "error_message" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "training_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "model_versions" (
    "id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "artifact_path" TEXT NOT NULL,
    "labels_path" TEXT NOT NULL,
    "labels" JSONB NOT NULL,
    "dataset_version" TEXT NOT NULL,
    "sample_count" INTEGER NOT NULL,
    "class_count" INTEGER NOT NULL,
    "accuracy" DOUBLE PRECISION NOT NULL,
    "precision" DOUBLE PRECISION NOT NULL,
    "recall" DOUBLE PRECISION NOT NULL,
    "f1_score" DOUBLE PRECISION NOT NULL,
    "classification_report" JSONB NOT NULL,
    "confusion_matrix" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "is_baseline" BOOLEAN NOT NULL DEFAULT false,
    "training_job_id" TEXT,
    "activated_by_id" TEXT,
    "activated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "model_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recognition_history" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "gesture_id" TEXT,
    "sign" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "model_version" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recognition_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "gestures_label_key" ON "gestures"("label");

-- CreateIndex
CREATE UNIQUE INDEX "dataset_samples_sample_key_key" ON "dataset_samples"("sample_key");

-- CreateIndex
CREATE INDEX "dataset_samples_gesture_id_is_valid_idx" ON "dataset_samples"("gesture_id", "is_valid");

-- CreateIndex
CREATE INDEX "training_jobs_status_idx" ON "training_jobs"("status");

-- CreateIndex
CREATE UNIQUE INDEX "model_versions_version_key" ON "model_versions"("version");

-- CreateIndex
CREATE UNIQUE INDEX "model_versions_training_job_id_key" ON "model_versions"("training_job_id");

-- CreateIndex
CREATE INDEX "model_versions_is_active_idx" ON "model_versions"("is_active");

-- CreateIndex
CREATE INDEX "recognition_history_user_id_created_at_idx" ON "recognition_history"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "dataset_samples" ADD CONSTRAINT "dataset_samples_gesture_id_fkey" FOREIGN KEY ("gesture_id") REFERENCES "gestures"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dataset_samples" ADD CONSTRAINT "dataset_samples_collected_by_id_fkey" FOREIGN KEY ("collected_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_jobs" ADD CONSTRAINT "training_jobs_triggered_by_id_fkey" FOREIGN KEY ("triggered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "model_versions" ADD CONSTRAINT "model_versions_training_job_id_fkey" FOREIGN KEY ("training_job_id") REFERENCES "training_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "model_versions" ADD CONSTRAINT "model_versions_activated_by_id_fkey" FOREIGN KEY ("activated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recognition_history" ADD CONSTRAINT "recognition_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recognition_history" ADD CONSTRAINT "recognition_history_gesture_id_fkey" FOREIGN KEY ("gesture_id") REFERENCES "gestures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

