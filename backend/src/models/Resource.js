import mongoose from 'mongoose';

export const RESOURCE_PERMISSIONS = ['READ', 'UPDATE'];

function validatePermissions(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return false;
  return arr.every((p) => RESOURCE_PERMISSIONS.includes(p));
}

const resourceSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: [true, 'Resource key is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]+$/, 'Resource key must be a lowercase alphanumeric slug'],
      minlength: [2, 'Resource key must be at least 2 characters'],
      maxlength: [64, 'Resource key must not exceed 64 characters'],
    },
    name: {
      type: String,
      required: [true, 'Resource name is required'],
      trim: true,
      minlength: [3, 'Resource name must be at least 3 characters'],
      maxlength: [100, 'Resource name must not exceed 100 characters'],
    },
    description: {
      type: String,
      required: [true, 'Resource description is required'],
      trim: true,
      maxlength: [500, 'Resource description must not exceed 500 characters'],
    },
    allowedPermissions: {
      type: [String],
      required: [true, 'Allowed permissions are required'],
      validate: {
        validator: validatePermissions,
        message: 'Allowed permissions must be a non-empty subset of READ, UPDATE',
      },
    },
    maxDurationMinutes: {
      type: Number,
      required: true,
      default: 120,
      min: [1, 'maxDurationMinutes must be at least 1'],
      max: [1440, 'maxDurationMinutes must not exceed 1440'],
      validate: {
        validator: Number.isInteger,
        message: 'maxDurationMinutes must be an integer',
      },
    },
    maxUsageLimit: {
      type: Number,
      required: true,
      default: 100,
      min: [1, 'maxUsageLimit must be at least 1'],
      max: [1000, 'maxUsageLimit must not exceed 1000'],
      validate: {
        validator: Number.isInteger,
        message: 'maxUsageLimit must be an integer',
      },
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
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

resourceSchema.index({ isActive: 1 });

const Resource = mongoose.model('Resource', resourceSchema);
export default Resource;
