// Copyright (c) 2025 Smart Site Team
// Regression test for P0-4: /system/graphic-plugins host route.
import { describe, it, expect, vi } from 'vitest';

const PLUGIN_VIEW = 'plugin:view';
const ALL = '*:*';

vi.mock('vue-router', async () => {
  const actual = await vi.importActual<typeof import('vue-router')>('vue-router');
  return {
    ...actual,
    createWebHistory: () => actual.createMemoryHistory(),
  };
});

const mockGraphicPluginListView = { name: 'GraphicPluginListView' };
const mockPipelineMetricsView = { name: 'PipelineMetricsView' };

vi.mock('../layouts/AppLayout.vue', () => ({ default: { name: 'AppLayout' } }));

vi.mock('@scada-editor/system', () => ({
  PermissionCodes: { PLUGIN_VIEW, ALL, SCRIPT_VIEW: 'script:view', PROJECT_VIEW: 'project:view' },
  isDebugSkipAuth: () => false,
  GraphicPluginListView: mockGraphicPluginListView,
  PipelineMetricsView: mockPipelineMetricsView,
}));

describe('host router - graphic plugins', () => {
  it('registers /system/graphic-plugins route with titleKey', async () => {
    const { dataRoutes } = await import('../router/index');
    const system = dataRoutes.find((r) => r.path === '/system');
    expect(system).toBeDefined();
    const children = (system!.children || []) as any[];
    const route = children.find((r) => r.path === 'graphic-plugins');
    expect(route).toBeDefined();
    expect(route!.name).toBe('graphic-plugins');
    expect(route!.meta?.titleKey).toBe('system.nav.graphicPlugins');
  });

  it('resolves the route component to GraphicPluginListView', async () => {
    const { dataRoutes } = await import('../router/index');
    const system = dataRoutes.find((r) => r.path === '/system')!;
    const route = (system.children as any[]).find((r) => r.path === 'graphic-plugins')!;
    const component = await route.component();
    expect(component).toBe(mockGraphicPluginListView);
  });

  it('keeps the pipeline-metrics route intact next to it', async () => {
    const { dataRoutes } = await import('../router/index');
    const system = dataRoutes.find((r) => r.path === '/system')!;
    const route = (system.children as any[]).find((r) => r.path === 'pipeline-metrics')!;
    expect(route).toBeDefined();
    expect(route.name).toBe('pipeline-metrics');
    expect(await route.component()).toBe(mockPipelineMetricsView);
  });

  it('maps the route to PLUGIN_VIEW permission', async () => {
    const { ROUTE_PERMISSIONS } = await import('../router/index');
    expect(ROUTE_PERMISSIONS['/system/graphic-plugins']).toBe(PLUGIN_VIEW);
  });

  it('allows access with PLUGIN_VIEW or admin wildcard, denies without permissions', async () => {
    const { canAccessByPermission } = await import('../router/index');
    expect(canAccessByPermission('/system/graphic-plugins', [PLUGIN_VIEW])).toBe(true);
    expect(canAccessByPermission('/system/graphic-plugins', [ALL])).toBe(true);
    expect(canAccessByPermission('/system/graphic-plugins', [])).toBe(false);
  });
});
