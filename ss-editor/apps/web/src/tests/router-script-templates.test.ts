// Copyright (c) 2025 Smart Site Team
// Regression test for P0-3: /system/script-templates host route.
import { describe, it, expect, vi } from 'vitest';

const SCRIPT_VIEW = 'script:view';
const ALL = '*:*';

vi.mock('vue-router', async () => {
  const actual = await vi.importActual<typeof import('vue-router')>('vue-router');
  return {
    ...actual,
    createWebHistory: () => actual.createMemoryHistory(),
  };
});

const mockScriptTemplateView = { name: 'ScriptTemplateView' };

vi.mock('../layouts/AppLayout.vue', () => ({ default: { name: 'AppLayout' } }));

vi.mock('@scada-editor/system', () => ({
  PermissionCodes: { SCRIPT_VIEW, ALL, PROJECT_VIEW: 'project:view', PLUGIN_VIEW: 'plugin:view' },
  isDebugSkipAuth: () => false,
  ScriptTemplateView: mockScriptTemplateView,
}));

describe('host router - script templates', () => {
  it('registers /system/script-templates with the name used by ScriptListView', async () => {
    const { dataRoutes } = await import('../router/index');
    const system = dataRoutes.find((r) => r.path === '/system');
    expect(system).toBeDefined();
    const children = (system!.children || []) as any[];
    const route = children.find((r) => r.path === 'script-templates');
    expect(route).toBeDefined();
    expect(route!.name).toBe('script-templates');
    expect(route!.meta?.titleKey).toBe('system.scriptTemplates.title');
  });

  it('resolves the route component to ScriptTemplateView', async () => {
    const { dataRoutes } = await import('../router/index');
    const system = dataRoutes.find((r) => r.path === '/system')!;
    const route = (system.children as any[]).find((r) => r.path === 'script-templates')!;
    const component = await route.component();
    expect(component).toBe(mockScriptTemplateView);
  });

  it('maps the route to SCRIPT_VIEW permission', async () => {
    const { ROUTE_PERMISSIONS } = await import('../router/index');
    expect(ROUTE_PERMISSIONS['/system/script-templates']).toBe(SCRIPT_VIEW);
  });

  it('allows access with SCRIPT_VIEW or admin wildcard, denies without permissions', async () => {
    const { canAccessByPermission } = await import('../router/index');
    expect(canAccessByPermission('/system/script-templates', [SCRIPT_VIEW])).toBe(true);
    expect(canAccessByPermission('/system/script-templates', [ALL])).toBe(true);
    expect(canAccessByPermission('/system/script-templates', [])).toBe(false);
  });
});
