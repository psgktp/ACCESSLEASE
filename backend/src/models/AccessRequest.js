import mongoose from 'mongoose';
import { RESOURCE_PERMISSIONS } from './Resource.js';

export const REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];

const accessRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resource',
      required: [true, 'resourceId is required'],
    },
    requestedPermissions: {
      type: [String],
      required: [true, 'requestedPermissions is required'],
      validate: {
        validator: (arr) =>
          Array.isArray(arr) && arr.length > 0 && arr.every((p) => RESOURCE_PERMISSIONS.includes(p)),
        message: 'requestedPermissions must be a non-empty subset of READ, UPDATE',
      },
    },
    requestedDurationMinutes: {
      type: Number,
      required: [true, 'requestedDurationMinutes is required'],
      min: [1, 'Duration must be at least 1 minute'],
      max: [1440, 'Duration must not exceed 1440 minutes'],
      validate: {
        validator: Number.isInteger,
        message: 'requestedDurationMinutes must be an integer',
      },
    },
    requestedMaxUsage: {
      type: Number,
      required: [true, 'requestedMaxUsage is required'],
      min: [1, 'Usage limit must be at least 1'],
      max: [1000, 'Usage limit must not exceed 1000'],
      validate: {
        validator: Number.isInteger,
        message: 'requestedMaxUsage must be an integer',
      },
    },
    reason: {
      type: String,
      required: [true, 'Justification reason is required'],
      trim: true,
      minlength: [10, 'Reason must be at least 10 characters'],
      maxlength: [500, 'Reason must not exceed 500 characters'],
    },
    status: {
      type: String,
      required: true,
      enum: REQUEST_STATUSES,
      default: 'PENDING',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewNote: {
      type: String,
      trim: true,
      maxlength: [500, 'reviewNote must not exceed 500 characters'],
      default: null,
    },
    approvedTerms: {
      type: new mongoose.Schema({
        permissions: {
          type: [String],
          required: true,
          validate: (value) => value.length > 0 && value.every((entry) => RESOURCE_PERMISSIONS.includes(entry)),
        },
        durationMinutes: { type: Number, required: true, min: 1, max: 1440, validate: Number.isInteger },
        maxUsage: { type: Number, required: true, min: 1, max: 1000, validate: Number.isInteger },
      }, { _id: false }),
      default: null,
    },
    leaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AccessLease',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

accessRequestSchema.index({ userId: 1, status: 1, createdAt: -1 });
accessRequestSchema.index({ status: 1, createdAt: -1 });
accessRequestSchema.index({ resourceId: 1, status: 1 });

const AccessRequest = mongoose.model('AccessRequest', accessRequestSchema);
export default AccessRequest;
