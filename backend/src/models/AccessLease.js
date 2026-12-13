import mongoose from 'mongoose';
import { RESOURCE_PERMISSIONS } from './Resource.js';

const accessLeaseSchema = new mongoose.Schema(
  {
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AccessRequest',
      required: [true, 'requestId is required'],
      unique: true,
    },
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
    grantedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'grantedBy is required'],
    },
    permissions: {
      type: [String],
      required: [true, 'permissions is required'],
      validate: {
        validator: (arr) =>
          Array.isArray(arr) && arr.length > 0 && arr.every((p) => RESOURCE_PERMISSIONS.includes(p)),
        message: 'permissions must be a non-empty subset of READ, UPDATE',
      },
    },
    startsAt: {
      type: Date,
      required: [true, 'startsAt is required'],
    },
    expiresAt: {
      type: Date,
      required: [true, 'expiresAt is required'],
      validate: {
        validator(value) {
          return !this.startsAt || value > this.startsAt;
        },
        message: 'expiresAt must be strictly greater than startsAt',
      },
    },
    maxUsage: {
      type: Number,
      required: [true, 'maxUsage is required'],
      min: [1, 'maxUsage must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'maxUsage must be an integer',
      },
    },
    usedCount: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'usedCount cannot be negative'],
      validate: [
        {
          validator: Number.isInteger,
          message: 'usedCount must be an integer',
        },
        {
          validator(value) {
            return this.maxUsage == null || value <= this.maxUsage;
          },
          message: 'usedCount cannot exceed maxUsage',
        },
      ],
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    revocationReason: {
      type: String,
      trim: true,
      maxlength: [500, 'revocationReason must not exceed 500 characters'],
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

accessLeaseSchema.index({ userId: 1, resourceId: 1, expiresAt: -1 });
accessLeaseSchema.index({ revokedAt: 1, expiresAt: 1 });

const AccessLease = mongoose.model('AccessLease', accessLeaseSchema);
export default AccessLease;
