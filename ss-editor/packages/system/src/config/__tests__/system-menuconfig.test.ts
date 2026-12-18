// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect } from 'vitest';
import * as menuConfig from '../system-menu.config';

const { PermissionCodes, ROLE_PERMISSIONS } = menuConfig;

const MUTATING_SUFFIXES = [
  'create', 'edit', 'delete', 'import', 'export', 'connect', 'configure', 'ack', 'write', 'config', 'menu',
];

describe('system-menu.config', () => {
  describe('PermissionCodes', () => {
    it('defines the wildcard ALL permission as *:*', () => {
      expect(PermissionCodes.ALL, 'ALL should be the wildcard permission').toBe('*:*');
    });

    it('defines view permissions for the main modules', () => {
      expect(PermissionCodes.PROJECT_VIEW, 'project view code').toBe('project:view');
      expect(PermissionCodes.DEVICE_VIEW, 'device view code').toBe('device:view');
      expect(PermissionCodes.DATATAG_VIEW, 'data tag view code').toBe('datatag:view');
      expect(PermissionCodes.ALARM_VIEW, 'alarm view code').toBe('alarm:view');
      expect(PermissionCodes.SCRIPT_VIEW, 'script view code').toBe('script:view');
      expect(PermissionCodes.REPORT_VIEW, 'report view code').toBe('report:view');
      expect(PermissionCodes.TEMPLATE_VIEW, 'template view code').toBe('template:view');
    });

    it('defines trend view permissions for both trend pages', () => {
      expect(PermissionCodes.HISTORICAL_TREND_VIEW, 'historical trend code').toBe('trend:view');
      expect(PermissionCodes.REALTIME_TREND_VIEW, 'real-time trend code').toBe('trend:realtime:view');
    });
  });

  describe('role permissions', () => {
    it('grants admin only the wildcard ALL permission', () => {
      expect(ROLE_PERMISSIONS.admin, 'admin should have exactly one permission').toEqual([PermissionCodes.ALL]);
      expect(ROLE_PERMISSIONS.admin, 'admin should not have per-module permissions').toHaveLength(1);
    });

    it('grants viewer only read-only permission codes', () => {
      const viewerCodes = ROLE_PERMISSIONS.viewer as readonly string[];
      expect(viewerCodes.length, 'viewer should have eleven permissions').toBe(11);
      viewerCodes.forEach((code) => {
        expect(code.endsWith(':view') || code === 'system:info', `${code} should be read-only`).toBe(true);
        MUTATING_SUFFIXES.forEach((suffix) => {
          expect(code.endsWith(`:${suffix}`), `${code} should not grant ${suffix}`).toBe(false);
        });
      });
    });

    it('includes every module view permission for viewer', () => {
      const viewerCodes = ROLE_PERMISSIONS.viewer;
      [
        PermissionCodes.DEVICE_VIEW,
        PermissionCodes.DEVICE_GROUP_VIEW,
        PermissionCodes.DATATAG_VIEW,
        PermissionCodes.PLUGIN_VIEW,
        PermissionCodes.ALARM_VIEW,
        PermissionCodes.SCRIPT_VIEW,
        PermissionCodes.REPORT_VIEW,
        PermissionCodes.TEMPLATE_VIEW,
        PermissionCodes.SYSTEM_INFO,
        PermissionCodes.HISTORICAL_TREND_VIEW,
        PermissionCodes.REALTIME_TREND_VIEW,
      ].forEach((code) => {
        expect(viewerCodes, `${code} should be granted to viewer`).toContain(code);
      });
    });

    it('does not grant viewer the wildcard permission', () => {
      expect(ROLE_PERMISSIONS.viewer, 'viewer should not have ALL').not.toContain(PermissionCodes.ALL);
    });

    it('grants user broader but still non-wildcard permissions', () => {
      expect(ROLE_PERMISSIONS.user.length, 'user should have more permissions than viewer').toBeGreaterThan(ROLE_PERMISSIONS.viewer.length);
      expect(ROLE_PERMISSIONS.user, 'user should not have ALL').not.toContain(PermissionCodes.ALL);
      expect(ROLE_PERMISSIONS.user, 'user should have create permission').toContain(PermissionCodes.DEVICE_CREATE);
    });
  });

  describe('module exports', () => {
    it('exports only permission codes and role mappings', () => {
      expect(Object.keys(menuConfig).sort(), 'no built-in menu array should be exported').toEqual([
        'PermissionCodes',
        'ROLE_PERMISSIONS',
      ]);
    });

    it('does not export any default menu list', () => {
      Object.keys(menuConfig).forEach((key) => {
        expect(/menu|default/i.test(key), `${key} should not be a built-in menu export`).toBe(false);
      });
    });
  });
});
