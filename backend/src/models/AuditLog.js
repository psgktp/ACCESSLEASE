import mongoose from 'mongoose';

export const AUDIT_ACTOR_ROLES = ['ADMIN', 'DEVELOPER', 'ANONYMOUS'];
export const AUDIT_OUTCOMES = ['SUCCESS', 'DENIED', 'FAILURE'];
export const AUDIT_TARGET_TYPES = [
  'USER',
  'RESOURCE',
  'ACCESS_REQUEST',
  'ACCESS_LEASE',
  'RESOURCE_CONTENT',
];

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorRole: {
      type: String,
      enum: AUDIT_ACTOR_ROLES,
      default: 'ANONYMOUS',
    },
    action: {
      type: String,
      required: [true, 'Audit action is required'],
      trim: true,
      maxlength: [100, 'Action must not exceed 100 characters'],
    },
    outcome: {
      type: String,
      required: [true, 'Audit outcome is required'],
      enum: AUDIT_OUTCOMES,
    },
    targetType: {
      type: String,
      enum: [...AUDIT_TARGET_TYPES, null],
      default: null,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    leaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AccessLease',
      default: null,
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resource',
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: [500, 'Reason must not exceed 500 characters'],
      default: null,
    },
    ipAddress: {
      type: String,
      trim: true,
      maxlength: [100, 'ipAddress must not exceed 100 characters'],
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, outcome: 1, createdAt: -1 });
auditLogSchema.index({ leaseId: 1, createdAt: -1 });

const AuditLog = mongoose.model('AuditLog', auditLogSchema);
export default AuditLog;
