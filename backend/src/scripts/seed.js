import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import config from '../config/env.js';
import { connectDatabase } from '../config/db.js';
import User from '../models/User.js';
import Resource from '../models/Resource.js';
import ResourceContent from '../models/ResourceContent.js';

const DEMO_RESOURCES = [
  {
    key: 'system-logs',
    name: 'System Logs',
    description: 'Application-owned demonstration service logs for troubleshooting.',
    allowedPermissions: ['READ'],
    maxDurationMinutes: 60,
    maxUsageLimit: 25,
    isActive: true,
  },
  {
    key: 'operational-reports',
    name: 'Operational Reports',
    description: 'Periodic operational reliability and latency summary reports.',
    allowedPermissions: ['READ'],
    maxDurationMinutes: 120,
    maxUsageLimit: 15,
    isActive: true,
  },
  {
    key: 'app-config',
    name: 'Application Configuration',
    description: 'Runtime feature flags and non-secret operational settings.',
    allowedPermissions: ['READ', 'UPDATE'],
    maxDurationMinutes: 30,
    maxUsageLimit: 10,
    isActive: true,
  },
];

function buildDemoContents(resourceMap) {
  return [
    {
      resourceId: resourceMap['system-logs']._id,
      resourceKey: 'system-logs',
      recordKey: 'log-auth-gateway-001',
      title: 'Auth Gateway Token Validation Event',
      payload: {
        timestamp: '2026-12-13T08:15:00.000Z',
        serviceName: 'accesslease-auth-gateway',
        severity: 'INFO',
        message: 'JWT signature verification succeeded for session batch #402.',
      },
    },
    {
      resourceId: resourceMap['system-logs']._id,
      resourceKey: 'system-logs',
      recordKey: 'log-lease-engine-002',
      title: 'Lease Quota Threshold Warning',
      payload: {
        timestamp: '2026-12-13T09:30:12.000Z',
        serviceName: 'accesslease-enforcement-engine',
        severity: 'WARN',
        message: 'Simulated lease quota reached 80% utilization in staging sandbox.',
      },
    },
    {
      resourceId: resourceMap['system-logs']._id,
      resourceKey: 'system-logs',
      recordKey: 'log-db-health-003',
      title: 'MongoDB Connection Pool Check',
      payload: {
        timestamp: '2026-12-13T10:05:45.000Z',
        serviceName: 'accesslease-storage-monitor',
        severity: 'INFO',
        message: 'Connection pool healthy (latency 2ms, 0 dropped operations).',
      },
    },
    {
      resourceId: resourceMap['operational-reports']._id,
      resourceKey: 'operational-reports',
      recordKey: 'report-q4-reliability',
      title: 'Q4 Platform Reliability Summary',
      payload: {
        reportTitle: 'Q4 Platform Reliability Summary',
        reportingPeriod: '2026-10-01 to 2026-12-13',
        status: 'PUBLISHED',
        summary: 'API uptime remained within SLO targets with zero severity-1 incidents.',
        metrics: {
          availabilityPercent: 99.96,
          p95LatencyMs: 42,
          authorizedOperations: 18420,
          deniedOperations: 114,
        },
      },
    },
    {
      resourceId: resourceMap['operational-reports']._id,
      resourceKey: 'operational-reports',
      recordKey: 'report-weekly-access-audit',
      title: 'Weekly Temporary Access Utilization Report',
      payload: {
        reportTitle: 'Weekly Temporary Access Utilization Report',
        reportingPeriod: '2026-12-06 to 2026-12-13',
        status: 'FINAL',
        summary: 'Average granted lease duration was 28 minutes with 4.1 average operations.',
        metrics: {
          totalRequests: 64,
          approvedRequests: 51,
          rejectedRequests: 9,
          revokedLeases: 3,
        },
      },
    },
    {
      resourceId: resourceMap['app-config']._id,
      resourceKey: 'app-config',
      recordKey: 'runtime-settings',
      title: 'Core Runtime Operational Settings',
      payload: {
        applicationName: 'AccessLease Demo Service',
        maintenanceMode: false,
        logLevel: 'INFO',
        maxRequestLimit: 120,
        applicationVersion: '1.0.0-demo',
      },
    },
    {
      resourceId: resourceMap['app-config']._id,
      resourceKey: 'app-config',
      recordKey: 'feature-flags',
      title: 'Non-Secret Feature Flags',
      payload: {
        applicationName: 'AccessLease Demo Service',
        maintenanceMode: false,
        logLevel: 'DEBUG',
        maxRequestLimit: 60,
        applicationVersion: '1.0.0-demo',
        enableStrictAuditView: true,
      },
    },
  ];
}

/**
 * Idempotently seed users, resources, and fictional resource contents.
 */
export async function seedDatabase({
  adminName = process.env.SEED_ADMIN_NAME || 'AccessLease Admin',
  adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@accesslease.local',
  adminPassword = process.env.SEED_ADMIN_PASSWORD,
  devPassword = process.env.SEED_DEV_PASSWORD,
} = {}) {
  if (
    !adminPassword ||
    !devPassword ||
    adminPassword.startsWith('replace_') ||
    devPassword.startsWith('replace_')
  ) {
    throw new Error(
      'SEED_ADMIN_PASSWORD and SEED_DEV_PASSWORD environment variables must be set to non-placeholder values before running the seed script.',
    );
  }
  if (bcrypt.truncates(adminPassword) || bcrypt.truncates(devPassword)) {
    throw new Error('Development seed passwords must fit within 72 UTF-8 bytes.');
  }

  const [adminHash, devHash] = await Promise.all([
    bcrypt.hash(adminPassword, config.bcryptSaltRounds),
    bcrypt.hash(devPassword, config.bcryptSaltRounds),
  ]);

  const userSpecs = [
    {
      name: adminName,
      email: adminEmail.toLowerCase(),
      passwordHash: adminHash,
      role: 'ADMIN',
      isActive: true,
    },
    {
      name: 'Aarav Nair',
      email: 'aarav.nair@accesslease.local',
      passwordHash: devHash,
      role: 'DEVELOPER',
      isActive: true,
    },
    {
      name: 'Maya Patel',
      email: 'maya.patel@accesslease.local',
      passwordHash: devHash,
      role: 'DEVELOPER',
      isActive: true,
    },
  ];

  const users = [];
  for (const spec of userSpecs) {
    const doc = await User.findOneAndUpdate(
      { email: spec.email },
      { $setOnInsert: spec },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
    users.push(doc);
  }

  const resourceMap = {};
  for (const resSpec of DEMO_RESOURCES) {
    const doc = await Resource.findOneAndUpdate(
      { key: resSpec.key },
      { $setOnInsert: resSpec },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
    resourceMap[resSpec.key] = doc;
  }

  const contents = buildDemoContents(resourceMap);
  const seededContents = [];
  for (const contentSpec of contents) {
    const doc = await ResourceContent.findOneAndUpdate(
      { resourceId: contentSpec.resourceId, recordKey: contentSpec.recordKey },
      { $setOnInsert: contentSpec },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
    seededContents.push(doc);
  }

  return {
    usersCount: users.length,
    resourcesCount: Object.keys(resourceMap).length,
    contentsCount: seededContents.length,
  };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  (async () => {
    try {
      await connectDatabase(config.mongodbUri);
      const summary = await seedDatabase();
      console.log('[Seed] Completed successfully:', summary);
      await mongoose.disconnect();
      process.exit(0);
    } catch (err) {
      console.error('[Seed] Failed:', err.message);
      await mongoose.disconnect().catch(() => {});
      process.exit(1);
    }
  })();
}
