import mongoose from 'mongoose';

const eventTimelineSchema = new mongoose.Schema(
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
    type: {
      type: String,
      enum: [
        'received',
        'signature_verified',
        'signature_failed',
        'validated',
        'validation_failed',
        'inspected',
        'replay_queued',
        'delivery_attempted',
        'delivery_succeeded',
        'delivery_failed',
      ],
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    occurredAt: {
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
    collection: 'event_timelines',
  }
);

eventTimelineSchema.index({ eventId: 1, occurredAt: 1 });
eventTimelineSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // Auto-delete expired entries

export const EventTimeline = mongoose.model('EventTimeline', eventTimelineSchema);
