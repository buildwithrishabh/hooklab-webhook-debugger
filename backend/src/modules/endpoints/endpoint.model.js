import mongoose from "mongoose";

// Rule for validating incoming JSON webhook payloads
const validationRuleSchema = new mongoose.Schema(
  {
    field: { type: String, required: true, trim: true, maxlength: 200 }, // Dot-notation key path
    type: {
      type: String,
      enum: ["string", "number", "boolean", "object", "array"],
      required: true,
    },
    required: { type: Boolean, default: true },
    enum: { type: [mongoose.Schema.Types.Mixed], default: undefined }, // Optional allowed values
  },
  { _id: false }, // Embedded subdocument; no separate _id
);

// HMAC signature verification config per endpoint
const signatureConfigSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false, required: true },
    headerName: {
      type: String,
      default: "x-webhook-signature",
      trim: true,
      lowercase: true,
      required: true,
    },
    algorithm: {
      type: String,
      enum: ["sha256"],
      default: "sha256",
      required: true,
    },
    secretEncrypted: { type: String, required: true }, // AES-256-GCM ciphertext (hidden from API)
    secretHint: { type: String, required: true }, // Last 4 chars shown in UI (e.g. …a1b2)
  },
  { _id: false },
);

// User-owned webhook receiver URL (/hooks/:slug)
const endpointSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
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
      default: "",
    },
    slug: {
      type: String,
      required: true,
      trim: true,
    }, // Public URL id (e.g. ep_9f3a1c2b8d4e)
    isEnabled: {
      type: Boolean,
      default: true,
      required: true,
    }, // false = /hooks/:slug returns 410 Gone
    destinationUrl: {
      type: String,
      trim: true,
      default: null,
    }, // Default target URL for replays where to want to send payload 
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
    }, // Sets expiresAt TTL for captured events
    eventCount: {
      type: Number,
      default: 0,
      required: true,
    }, // Incremented on each captured webhook
    lastEventAt: {
      type: Date,
      default: null,
    }, // Timestamp of most recent webhook
  },
  {
    timestamps: true,
    collection: "endpoints",
  },
);

endpointSchema.index({ slug: 1 }, { unique: true }); // Unique lookup for /hooks/:slug
endpointSchema.index({ ownerId: 1, createdAt: -1 }); // Fast sorted list per owner

export const Endpoint = mongoose.model("Endpoint", endpointSchema);
