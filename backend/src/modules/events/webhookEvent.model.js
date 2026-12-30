import mongoose from 'mongoose';

// Har ek incoming webhook request ka poora record yahan save hota hai
const webhookEventSchema = new mongoose.Schema(
  {
    // Kis endpoint (/hooks/:slug) par webhook aaya
    endpointId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Endpoint',
      required: true,
    },
    // Endpoint ka owner (security aur fast user-level queries ke liye)
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // HTTP method jaise POST, GET, PUT (hamesha uppercase mein)
    method: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    // Request ka URL path (query string ke bina)
    path: {
      type: String,
      required: true,
      trim: true,
    },
    // Incoming request ke saare headers (Mixed = dynamic object)
    headers: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },
    // URL ke query params (jaise ?source=stripe)
    query: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },
    contentType: {
      type: String,
      default: null,
    },
    // Asli raw body string — HMAC signature check aur replay ke liye zaroori
    rawBody: {
      type: String,
      default: '',
    },
    // Agar body valid JSON ho to parsed object, warna null
    parsedBody: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    // Payload ka exact size bytes mein
    bodySizeBytes: {
      type: Number,
      required: true,
      default: 0,
    },
    // Kis IP address se request aayi
    sourceIp: {
      type: String,
      default: null,
    },
    // HookLab ne sender ko kya status code bheja (normally 200)
    responseStatus: {
      type: Number,
      required: true,
      default: 200,
    },
    // Request process karne mein kitna time laga aur response ka type
    responseMetadata: {
      processingTimeMs: { type: Number, default: 0 },
      contentType: { type: String, default: 'application/json' },
    },
    // HMAC signature verification ka result (Phase 4 mein verify hoga)
    signatureStatus: {
      type: String,
      enum: ['not_configured', 'missing', 'valid', 'invalid'],
      default: 'not_configured',
      required: true,
    },
    // JSON validation rules ka result (Phase 4 mein validate hoga)
    validationStatus: {
      type: String,
      enum: ['not_configured', 'skipped_non_json', 'valid', 'invalid'],
      default: 'not_configured',
      required: true,
    },
    // Agar payload validation fail ho to har error ki detail yahan save hoti hai
    validationErrors: {
      type: [
        new mongoose.Schema(
          {
            field: { type: String, required: true },
            rule: { type: String, required: true },
            message: { type: String, required: true },
          },
          { _id: false } // Subdocument ke liye alag `_id` nahi chahiye
        ),
      ],
      default: [],
    },
    // User ne is event ki detail pehli baar kab khol kar dekhi
    firstInspectedAt: {
      type: Date,
      default: null,
    },
    // Webhook exact kab receive hua
    receivedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    // Is date ke baad MongoDB is event ko khud delete kar dega (retentionDays ke hisaab se)
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: false, // createdAt/updatedAt ki zaroorat nahi, receivedAt already hai
    collection: 'webhook_events',
  }
);

// Fast history list aur filters ke liye indexes (newest event sabse upar)
webhookEventSchema.index({ endpointId: 1, receivedAt: -1 });
webhookEventSchema.index({ endpointId: 1, method: 1, receivedAt: -1 });
webhookEventSchema.index({ endpointId: 1, validationStatus: 1, receivedAt: -1 });
webhookEventSchema.index({ endpointId: 1, signatureStatus: 1, receivedAt: -1 });
webhookEventSchema.index({ ownerId: 1, receivedAt: -1 });
// TTL index: jaise hi `expiresAt` time nikle, MongoDB automatically document delete karega
webhookEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);
