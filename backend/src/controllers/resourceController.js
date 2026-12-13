import {
  createResource,
  getResourceById,
  listResources,
  updateResource,
} from '../services/resourceService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function getResources(req, res, next) {
  try {
    const resources = await listResources({ role: req.user.role });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Resources retrieved',
      data: resources,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getResource(req, res, next) {
  try {
    const resource = await getResourceById({
      id: req.params.id,
      role: req.user.role,
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Resource retrieved',
      data: resource,
    });
  } catch (err) {
    return next(err);
  }
}

export async function postResource(req, res, next) {
  try {
    const resource = await createResource({
      data: req.validatedBody,
      actor: req.user,
      ipAddress: req.ip,
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Resource created',
      data: resource,
    });
  } catch (err) {
    return next(err);
  }
}

export async function patchResource(req, res, next) {
  try {
    const resource = await updateResource({
      id: req.params.id,
      data: req.validatedBody,
      actor: req.user,
      ipAddress: req.ip,
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Resource updated',
      data: resource,
    });
  } catch (err) {
    return next(err);
  }
}
