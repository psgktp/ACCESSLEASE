import { RESOURCE_PERMISSIONS } from '../models/Resource.js';
import { allowFields, choice, integer, invalid, objectId, textField } from '../utils/apiInputs.js';

const MIN_DURATION_MINUTES = 1;
const MAX_DURATION_MINUTES = 1440;

function permissions(value) {
  if (!Array.isArray(value) || !value.length || value.length > RESOURCE_PERMISSIONS.length ||
      new Set(value).size !== value.length || value.some((entry) => !RESOURCE_PERMISSIONS.includes(entry))) {
    throw invalid('Permissions must be a non-empty array of distinct READ or UPDATE values');
  }
  return value;
}

export function requestInput(body) {
  allowFields(body, ['resourceId', 'requestedPermissions', 'requestedDurationMinutes', 'requestedMaxUsage', 'reason']);
  return {
    resourceId: objectId(body.resourceId),
    requestedPermissions: permissions(body.requestedPermissions),
    requestedDurationMinutes: integer(
      body.requestedDurationMinutes, MIN_DURATION_MINUTES, MAX_DURATION_MINUTES, 'requestedDurationMinutes',
    ),
    requestedMaxUsage: integer(body.requestedMaxUsage, 1, 1000, 'requestedMaxUsage'),
    reason: textField(body.reason, 10, 500, 'reason'),
  };
}

export function approvalInput(body) {
  allowFields(body, ['approvedPermissions', 'approvedDurationMinutes', 'approvedMaxUsage', 'reviewNote']);
  const input = {};
  if (Object.hasOwn(body, 'approvedPermissions')) input.permissions = permissions(body.approvedPermissions);
  if (Object.hasOwn(body, 'approvedDurationMinutes')) {
    input.durationMinutes = integer(
      body.approvedDurationMinutes, MIN_DURATION_MINUTES, MAX_DURATION_MINUTES, 'approvedDurationMinutes',
    );
  }
  if (Object.hasOwn(body, 'approvedMaxUsage')) input.maxUsage = integer(body.approvedMaxUsage, 1, 1000, 'approvedMaxUsage');
  if (Object.hasOwn(body, 'reviewNote')) input.reviewNote = textField(body.reviewNote, 0, 500, 'reviewNote');
  return input;
}

export function validateConfigUpdate(req, _res, next) {
  try {
    const { recordKey = 'runtime-settings', payload } = allowFields(req.body, ['recordKey', 'payload']);
    choice(recordKey, ['runtime-settings', 'feature-flags'], 'configuration record');
    const allowed = ['maintenanceMode', 'logLevel', 'maxRequestLimit'];
    if (recordKey === 'feature-flags') allowed.push('enableStrictAuditView');
    allowFields(payload, allowed);
    if (!Object.keys(payload).length) throw invalid('Provide at least one configuration field');

    const changes = {};
    if (Object.hasOwn(payload, 'logLevel')) {
      changes['payload.logLevel'] = choice(payload.logLevel, ['DEBUG', 'INFO', 'WARN', 'ERROR'], 'logLevel');
    }
    if (Object.hasOwn(payload, 'maxRequestLimit')) {
      changes['payload.maxRequestLimit'] = integer(payload.maxRequestLimit, 1, 10_000, 'maxRequestLimit');
    }
    for (const field of ['maintenanceMode', 'enableStrictAuditView']) {
      if (Object.hasOwn(payload, field)) {
        if (typeof payload[field] !== 'boolean') throw invalid(`${field} must be a boolean`);
        changes[`payload.${field}`] = payload[field];
      }
    }
    req.configUpdate = { recordKey, changes };
    return next();
  } catch (err) {
    return next(err);
  }
}
