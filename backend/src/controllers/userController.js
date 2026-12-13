import { getUserById, listUsers, updateUserStatus } from '../services/userService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function getUsers(req, res, next) {
  try {
    const { users, meta } = await listUsers(req.validatedQuery);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Users retrieved',
      data: users,
      meta,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getUser(req, res, next) {
  try {
    const user = await getUserById(req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'User retrieved',
      data: user,
    });
  } catch (err) {
    return next(err);
  }
}

export async function patchUserStatus(req, res, next) {
  try {
    const user = await updateUserStatus({
      userId: req.params.id,
      isActive: req.validatedBody.isActive,
      actor: req.user,
      ipAddress: req.ip,
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'User status updated',
      data: user,
    });
  } catch (err) {
    return next(err);
  }
}
