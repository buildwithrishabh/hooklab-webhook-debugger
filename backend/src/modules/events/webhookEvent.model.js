import mongoose from 'mongoose';

const webhookEventSchema = new mongoose.Schema(
  {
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
    method: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    path: {
      type: String,
      required: true,
      trim: true,
    },
    headers: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },
    query: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },
    contentType: {
      type: String,
      default: null,
    },
    rawBody: {
      type: String,
      default: '',
    },
    parsedBody: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    bodySizeBytes: {
      type: Number,
      required: true,
      default: 0,
    },
    sourceIp: {
      type: String,
      default: null,
    },
    responseStatus: {
      type: Number,
      required: true,
      default: 200,
    },
    responseMetadata: {
      processingTimeMs: { type: Number, default: 0 },
      contentType: { type: String, default: 'application/json' },
    },
    signatureStatus: {
      type: String,
      enum: ['not_configured', 'missing', 'valid', 'invalid'],
      default: 'not_configured',
      required: true,
    },
    validationStatus: {
      type: String,
      enum: ['not_configured', 'skipped_non_json', 'valid', 'invalid'],
      default: 'not_configured',
      required: true,
    },
    validationErrors: {
      type: [
        new mongoose.Schema(
          {
            field: { type: String, required: true },
            rule: { type: String, required: true },
            message: { type: String, required: true },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    firstInspectedAt: {
      type: Date,
      default: null,
    },
    receivedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: false,
    collection: 'webhook_events',
  }
);

webhookEventSchema.index({ endpointId: 1, receivedAt: -1 });
webhookEventSchema.index({ endpointId: 1, method: 1, receivedAt: -1 });
webhookEventSchema.index({ endpointId: 1, validationStatus: 1, receivedAt: -1 });
webhookEventSchema.index({ endpointId: 1, signatureStatus: 1, receivedAt: -1 });
webhookEventSchema.index({ ownerId: 1, receivedAt: -1 });
webhookEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // Auto-delete expired events

export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);
