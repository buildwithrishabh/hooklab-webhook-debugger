import mongoose from 'mongoose';

const validationRuleSchema = new mongoose.Schema(
  {
    field: { type: String, required: true, trim: true, maxlength: 200 },
    type: {
      type: String,
      enum: ['string', 'number', 'boolean', 'object', 'array'],
      required: true,
    },
    required: { type: Boolean, default: true },
    enum: { type: [mongoose.Schema.Types.Mixed], default: undefined },
  },
  { _id: false }
);

const signatureConfigSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false, required: true },
    headerName: {
      type: String,
      default: 'x-webhook-signature',
      trim: true,
      lowercase: true,
      required: true,
    },
    algorithm: {
      type: String,
      enum: ['sha256'],
      default: 'sha256',
      required: true,
    },
    secretEncrypted: { type: String, required: true },
    secretHint: { type: String, required: true },
  },
  { _id: false }
);

const endpointSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    slug: {
      type: String,
      required: true,
      trim: true,
    },
    isEnabled: {
      type: Boolean,
      default: true,
      required: true,
    },
    destinationUrl: {
      type: String,
      trim: true,
      default: null,
    },
    signatureConfig: {
      type: signatureConfigSchema,
      required: true,
    },
    validationRules: {
      type: [validationRuleSchema],
      default: [],
    },
    retentionDays: {
      type: Number,
      default: 30,
      min: 1,
      max: 90,
      required: true,
    },
    eventCount: {
      type: Number,
      default: 0,
      required: true,
    },
    lastEventAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'endpoints',
  }
);

endpointSchema.index({ slug: 1 }, { unique: true });
endpointSchema.index({ ownerId: 1, createdAt: -1 });

export const Endpoint = mongoose.model('Endpoint', endpointSchema);
