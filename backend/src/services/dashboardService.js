import AccessLease from '../models/AccessLease.js';
import AccessRequest from '../models/AccessRequest.js';
import AuditLog from '../models/AuditLog.js';
import Resource from '../models/Resource.js';
import User from '../models/User.js';
import { leaseSummaryPipeline } from './leaseService.js';

const admitted = 'RESOURCE_ACCESS_ADMITTED';
const denied = 'RESOURCE_ACCESS_DENIED';

function activity(filter) {
  return AuditLog.find(filter).sort({ createdAt: -1, _id: -1 }).limit(10);
}

export async function dashboardStats(user) {
  const now = new Date();
  if (user.role === 'ADMIN') {
    const [totalUsers, activeResources, pendingRequests, leaseCounts,
      deniedAttempts, deniedAttempts24h, [usage], recentActivity] = await Promise.all([
      User.countDocuments(),
      Resource.countDocuments({ isActive: true }),
      AccessRequest.countDocuments({ status: 'PENDING' }),
      AccessLease.aggregate([...leaseSummaryPipeline({}, now), { $group: { _id: '$effectiveState', count: { $sum: 1 } } }]),
      AuditLog.countDocuments({ action: denied }),
      AuditLog.countDocuments({ action: denied, createdAt: { $gte: new Date(now.getTime() - 86_400_000) } }),
      AccessLease.aggregate([
        { $group: { _id: '$resourceId', admittedOperations: { $sum: '$usedCount' } } },
        { $facet: {
          totals: [{ $group: { _id: null, count: { $sum: '$admittedOperations' } } }],
          byResource: [
            { $project: { _id: 0, resourceId: '$_id', admittedOperations: 1 } },
            { $sort: { admittedOperations: -1, resourceId: 1 } },
            { $limit: 100 },
          ],
        } },
      ]),
      activity({}),
    ]);
    const counts = Object.fromEntries(leaseCounts.map(({ _id, count }) => [_id, count]));
    return {
      totalUsers, activeResources, pendingRequests, deniedAttempts, deniedAttempts24h,
      admittedOperations: usage.totals[0]?.count ?? 0,
      activeLeases: counts.ACTIVE ?? 0, expiredLeases: counts.EXPIRED ?? 0, exhaustedLeases: counts.EXHAUSTED ?? 0,
      revokedLeases: counts.REVOKED ?? 0, scheduledLeases: counts.SCHEDULED ?? 0, unavailableLeases: counts.UNAVAILABLE ?? 0,
      usageByResource: usage.byResource, recentActivity,
    };
  }

  const userId = user._id;
  const actorId = user._id;
  const [availableResources, myPendingRequests, active, totals, myDeniedAttempts, personalAccessHistory] = await Promise.all([
    Resource.countDocuments({ isActive: true }),
    AccessRequest.countDocuments({ userId, status: 'PENDING' }),
    AccessLease.aggregate([
      ...leaseSummaryPipeline({ userId }, now),
      { $match: { effectiveState: 'ACTIVE' } },
      { $group: { _id: null, count: { $sum: 1 }, remaining: { $sum: '$remainingUsage' } } },
    ]),
    AccessLease.aggregate([
      { $match: { userId } },
      { $group: { _id: null, operations: { $sum: '$usedCount' } } },
    ]),
    AuditLog.countDocuments({ actorId, action: denied }),
    activity({ actorId, action: { $in: [admitted, denied, 'RESOURCE_OPERATION_COMPLETED', 'RESOURCE_OPERATION_FAILED'] } }),
  ]);

  return {
    availableResources, myPendingRequests, myActiveLeases: active[0]?.count ?? 0,
    myRemainingOperations: active[0]?.remaining ?? 0, myTotalOperations: totals[0]?.operations ?? 0,
    myDeniedAttempts, personalAccessHistory,
  };
}
