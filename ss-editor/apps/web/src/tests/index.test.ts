// Copyright (c) 2025 Smart Site Team
// Regression tests for the data-platform route tree under /system.
import { describe, it, expect, vi } from 'vitest';

const PROJECT_VIEW = 'project:view';
const DEVICE_VIEW = 'device:view';
const ALL = '*:*';

vi.mock('vue-router', async () => {
  const actual = await vi.importActual<typeof import('vue-router')>('vue-router');
  return {
    ...actual,
    createWebHistory: () => actual.createMemoryHistory(),
  };
});

const mockSystemLayout = { name: 'MockSystemLayout' };
const mockProjectManageView = { name: 'MockProjectManageView' };
const mockPagePreviewTabView = { name: 'MockPagePreviewTabView' };
const mockDeviceDetailView = { name: 'MockDeviceDetailView' };

vi.mock('../layouts/AppLayout.vue', () => ({ default: { name: 'MockAppLayout' } }));

vi.mock('@scada-editor/editor', () => ({
  SystemLayout: mockSystemLayout,
}));

vi.mock('@scada-editor/system', () => ({
  PermissionCodes: { PROJECT_VIEW, DEVICE_VIEW, ALL },
  isDebugSkipAuth: () => false,
  ProjectManageView: mockProjectManageView,
  PagePreviewTabView: mockPagePreviewTabView,
  DeviceDetailView: mockDeviceDetailView,
}));

function systemChildren(dataRoutes: any[]) {
  const system = dataRoutes.find((route) => route.path === '/system');
  expect(system, 'data route tree must expose /system').toBeDefined();
  return system!.children as any[];
}

function findSystemRoute(dataRoutes: any[], childPath: string) {
  const route = systemChildren(dataRoutes).find((child) => child.path === childPath);
  expect(route, `expected /system/${childPath} to exist`).toBeDefined();
  return route!;
}

describe('data route tree - system routes', () => {
  it('registers project-manage with its title key', async () => {
    const { dataRoutes } = await import('../router/index');
    const route = findSystemRoute(dataRoutes, 'projects/:projectId/manage');

    expect(route.name, 'project management route name must match navigation').toBe('project-manage');
    expect(route.meta?.titleKey, 'project management title key must be stable').toBe('system.projectManage.title');
  });

  it('registers system-preview with its title key', async () => {
    const { dataRoutes } = await import('../router/index');
    const route = findSystemRoute(dataRoutes, 'preview/:pageName');

    expect(route.name, 'preview route name must match navigation').toBe('system-preview');
    expect(route.meta?.titleKey, 'preview title key must be stable').toBe('system.nav.preview');
  });

  it('registers device-detail with its title key', async () => {
    const { dataRoutes } = await import('../router/index');
    const route = findSystemRoute(dataRoutes, 'devices/:deviceId');

    expect(route.name, 'device detail route name must match navigation').toBe('device-detail');
    expect(route.meta?.titleKey, 'device detail title key must be stable').toBe('system.routes.deviceDetail');
  });

  it('resolves dynamic components for the system shell and key child routes', async () => {
    const { dataRoutes } = await import('../router/index');
    const system = dataRoutes.find((route) => route.path === '/system')!;

    expect(await system.component!(), 'system shell must resolve to SystemLayout').toBe(mockSystemLayout);
    expect(
      await findSystemRoute(dataRoutes, 'projects/:projectId/manage').component(),
      'project-manage must resolve to ProjectManageView',
    ).toBe(mockProjectManageView);
    expect(
      await findSystemRoute(dataRoutes, 'preview/:pageName').component(),
      'system-preview must resolve to PagePreviewTabView',
    ).toBe(mockPagePreviewTabView);
    expect(
      await findSystemRoute(dataRoutes, 'devices/:deviceId').component(),
      'device-detail must resolve to DeviceDetailView',
    ).toBe(mockDeviceDetailView);
  });

  it('maps parent permissions used by the key system routes', async () => {
    const { ROUTE_PERMISSIONS } = await import('../router/index');

    expect(ROUTE_PERMISSIONS['/system/projects'], 'project routes must use PROJECT_VIEW').toBe(PROJECT_VIEW);
    expect(ROUTE_PERMISSIONS['/system/preview'], 'preview routes must use PROJECT_VIEW').toBe(PROJECT_VIEW);
    expect(ROUTE_PERMISSIONS['/system/devices'], 'device routes must use DEVICE_VIEW').toBe(DEVICE_VIEW);
  });

  it('checks inherited permissions for concrete detail paths', async () => {
    const { canAccessByPermission } = await import('../router/index');

    expect(
      canAccessByPermission('/system/projects/project-1/manage', [PROJECT_VIEW]),
      'project-manage must inherit PROJECT_VIEW',
    ).toBe(true);
    expect(
      canAccessByPermission('/system/projects/project-1/manage', []),
      'project-manage must deny without PROJECT_VIEW',
    ).toBe(false);
    expect(
      canAccessByPermission('/system/preview/overview', [PROJECT_VIEW]),
      'system-preview must inherit PROJECT_VIEW',
    ).toBe(true);
    expect(
      canAccessByPermission('/system/preview/overview', []),
      'system-preview must deny without PROJECT_VIEW',
    ).toBe(false);
    expect(
      canAccessByPermission('/system/devices/device-1', [DEVICE_VIEW]),
      'device-detail must inherit DEVICE_VIEW',
    ).toBe(true);
    expect(
      canAccessByPermission('/system/devices/device-1', []),
      'device-detail must deny without DEVICE_VIEW',
    ).toBe(false);
    expect(
      canAccessByPermission('/system/devices/device-1', [ALL]),
      'admin wildcard must grant detail access',
    ).toBe(true);
  });
});
