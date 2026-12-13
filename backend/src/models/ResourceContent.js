import mongoose from 'mongoose';

export const RESOURCE_CONTENT_KEYS = ['system-logs', 'operational-reports', 'app-config'];

const resourceContentSchema = new mongoose.Schema(
  {
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resource',
      required: [true, 'resourceId is required'],
    },
    resourceKey: {
      type: String,
      required: [true, 'resourceKey is required'],
      enum: RESOURCE_CONTENT_KEYS,
    },
    recordKey: {
      type: String,
      required: [true, 'recordKey is required'],
      trim: true,
      maxlength: [100, 'recordKey must not exceed 100 characters'],
    },
    title: {
      type: String,
      required: [true, 'title is required'],
      trim: true,
      maxlength: [150, 'title must not exceed 150 characters'],
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: [true, 'payload is required'],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    version: {
      type: Number,
      required: true,
      default: 1,
      min: [1, 'version must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'version must be an integer',
      },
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

resourceContentSchema.index({ resourceId: 1, recordKey: 1 }, { unique: true });
resourceContentSchema.index({ resourceKey: 1, updatedAt: -1 });

const ResourceContent = mongoose.model('ResourceContent', resourceContentSchema);
export default ResourceContent;
