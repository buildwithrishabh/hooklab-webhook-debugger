import mongoose from 'mongoose';

const deliveryAttemptSchema = new mongoose.Schema(
  {
    attemptNumber: { type: Number, required: true },
    responseStatus: { type: Number, default: null },
    durationMs: { type: Number, required: true, default: 0 },
    responseHeaders: { type: mongoose.Schema.Types.Mixed, default: null },
    responseBodySnippet: { type: String, default: null },
    errorMessage: { type: String, default: null },
    attemptedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const deliverySchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WebhookEvent',
      required: true,
    },
    endpointId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Endpoint',
      required: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    targetUrl: {
      type: String,
      required: true,
      trim: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['queued', 'in_progress', 'succeeded', 'failed'],
      default: 'queued',
      required: true,
    },
    attemptCount: {
      type: Number,
      default: 0,
      required: true,
    },
    maxAttempts: {
      type: Number,
      default: 3,
      required: true,
    },
    attempts: {
      type: [deliveryAttemptSchema],
      default: [],
    },
    lastStatusCode: {
      type: Number,
      default: null,
    },
    lastDurationMs: {
      type: Number,
      default: null,
    },
    bullJobId: {
      type: String,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: 'deliveries',
  }
);

deliverySchema.index({ endpointId: 1, idempotencyKey: 1 }, { unique: true }); // Enforce idempotent replay
deliverySchema.index({ eventId: 1, createdAt: -1 });
deliverySchema.index({ endpointId: 1, status: 1, createdAt: -1 });
deliverySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // Auto-delete expired deliveries

export const Delivery = mongoose.model('Delivery', deliverySchema);
