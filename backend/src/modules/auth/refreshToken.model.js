import mongoose from 'mongoose';

// Stores hashed refresh tokens for rotation & reuse detection
const refreshTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    }, // Token owner
    tokenHash: {
      type: String,
      required: true,
    }, // SHA-256 hash of raw token
    expiresAt: {
      type: Date,
      required: true,
    }, // Expiry timestamp
    revokedAt: {
      type: Date,
      default: null,
    }, // null = active, Date = revoked
    replacedByTokenHash: {
      type: String,
      default: null,
    }, // New token hash after rotation
  },
  {
    timestamps: true,
    collection: 'refresh_tokens',
  }
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true }); // Unique lookup
refreshTokenSchema.index({ userId: 1, revokedAt: 1 }); // Active sessions per user
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // Auto-delete expired

export const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);
