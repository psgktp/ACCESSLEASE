import Resource from '../models/Resource.js';
import { AppError } from '../utils/appError.js';
import { recordAuditEvent } from './auditService.js';

function formatResource(resourceDoc) {
  return {
    id: resourceDoc._id.toString(),
    key: resourceDoc.key,
    name: resourceDoc.name,
    description: resourceDoc.description,
    allowedPermissions: resourceDoc.allowedPermissions,
    maxDurationMinutes: resourceDoc.maxDurationMinutes,
    maxUsageLimit: resourceDoc.maxUsageLimit,
    isActive: resourceDoc.isActive,
    createdAt: resourceDoc.createdAt,
    updatedAt: resourceDoc.updatedAt,
  };
}

export async function listResources({ role }) {
  const filter = role === 'ADMIN' ? {} : { isActive: true };
  const resources = await Resource.find(filter).sort({ createdAt: 1 });
  return resources.map(formatResource);
}

export async function getResourceById({ id, role }) {
  const filter = role === 'ADMIN' ? { _id: id } : { _id: id, isActive: true };
  const resource = await Resource.findOne(filter);
  if (!resource) {
    throw new AppError(404, 'NOT_FOUND', 'Resource not found');
  }
  return formatResource(resource);
}

export async function createResource({ data, actor, ipAddress }) {
  const existing = await Resource.findOne({ key: data.key });
  if (existing) {
    throw new AppError(409, 'CONFLICT', `Resource with key '${data.key}' already exists`);
  }

  const resource = await Resource.create({
    key: data.key,
    name: data.name,
    description: data.description,
    allowedPermissions: data.allowedPermissions,
    maxDurationMinutes: data.maxDurationMinutes,
    maxUsageLimit: data.maxUsageLimit,
    isActive: data.isActive,
  });

  await recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.role,
    action: 'RESOURCE_CREATED',
    outcome: 'SUCCESS',
    targetType: 'RESOURCE',
    targetId: resource._id,
    resourceId: resource._id,
    ipAddress,
    metadata: {
      key: resource.key,
      allowedPermissions: resource.allowedPermissions,
    },
  });

  return formatResource(resource);
}

export async function updateResource({ id, data, actor, ipAddress }) {
  const resource = await Resource.findById(id);
  if (!resource) {
    throw new AppError(404, 'NOT_FOUND', 'Resource not found');
  }

  const wasActive = resource.isActive;
  const updatableFields = [
    'name',
    'description',
    'allowedPermissions',
    'maxDurationMinutes',
    'maxUsageLimit',
    'isActive',
  ];

  for (const field of updatableFields) {
    if (field in data) {
      resource[field] = data[field];
    }
  }

  await resource.save();

  const action =
    wasActive && resource.isActive === false ? 'RESOURCE_DEACTIVATED' : 'RESOURCE_UPDATED';

  await recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.role,
    action,
    outcome: 'SUCCESS',
    targetType: 'RESOURCE',
    targetId: resource._id,
    resourceId: resource._id,
    ipAddress,
    metadata: {
      key: resource.key,
      updatedFields: Object.keys(data),
      isActive: resource.isActive,
    },
  });

  return formatResource(resource);
}
