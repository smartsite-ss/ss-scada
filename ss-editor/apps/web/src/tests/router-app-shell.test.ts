// Copyright (c) 2025 Smart Site Team
// Regression tests for product-mode routing, navigation guards and browser title.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const permissionCodesFixture = {
  PROJECT_VIEW: 'project:view',
  DEVICE_VIEW: 'device:view',
  PLUGIN_VIEW: 'plugin:view',
  SCRIPT_VIEW: 'script:view',
  REPORT_VIEW: 'report:view',
  TEMPLATE_VIEW: 'template:view',
  SYSTEM_SETTINGS: 'system:settings',
  ALL: '*:*',
};

const mockView = { name: 'MockDataView' };
const mockLayout = { name: 'MockSystemLayout' };
const documentTitleFixture = { title: '' };
let mockDebugSkipAuth = false;
let mockAuthStore: any;
let mockMenuStore: any;
let capturedRouterOptions: any;
let capturedBeforeEach: any;
let capturedAfterEach: any;

const createRouterSpy = vi.fn((options: any) => {
  capturedRouterOptions = options;
  return {
    beforeEach: (guard: any) => {
      capturedBeforeEach = guard;
    },
    afterEach: (hook: any) => {
      capturedAfterEach = hook;
    },
  };
});

vi.mock('vue-router', async () => {
  const actual = await vi.importActual<typeof import('vue-router')>('vue-router');
  return {
    ...actual,
    createWebHistory: () => actual.createMemoryHistory(),
    createRouter: createRouterSpy,
  };
});

vi.mock('../layouts/AppLayout.vue', () => ({ default: { name: 'MockAppLayout' } }));

vi.mock('@scada-editor/editor', () => ({
  ConfigTestPage: mockView,
  SystemLayout: mockLayout,
}));

vi.mock('@scada-editor/system', () => ({
  PermissionCodes: permissionCodesFixture,
  isDebugSkipAuth: () => mockDebugSkipAuth,
  useAuthStore: () => mockAuthStore,
  useMenuStore: () => mockMenuStore,
  SystemHomeView: mockView,
  ProjectListView: mockView,
  ProjectManageView: mockView,
  PageManagementView: mockView,
  PagePreviewTabView: mockView,
  DeviceListView: mockView,
  DeviceDetailView: mockView,
  DeviceMonitorView: mockView,
  PluginListView: mockView,
  PluginDetailView: mockView,
  PluginMonitorView: mockView,
  GraphicPluginListView: mockView,
  PipelineMetricsView: mockView,
  AlarmListView: mockView,
  RealtimeAlarmView: mockView,
  AlarmStatisticsView: mockView,
  ScriptListView: mockView,
  ScriptTemplateView: mockView,
  ReportsView: mockView,
  ControlLogsView: mockView,
  SettingsView: mockView,
  UserListView: mockView,
  RoleListView: mockView,
  PositionListView: mockView,
  MenuManageView: mockView,
  DictView: mockView,
  NotificationChannelView: mockView,
  SystemInfoView: mockView,
  HealthView: mockView,
  DatabaseOpsView: mockView,
  BaseServicesView: mockView,
  SetupWizardView: mockView,
  WebSocketMonitorView: mockView,
  AiProviderConfigView: mockView,
  TerminalView: mockView,
  KnowledgeView: mockView,
  GalleryView: mockView,
  TemplateListView: mockView,
  CanvasTemplateAdmin: mockView,
  HistoricalTrendView: mockView,
  RealTimeTrendView: mockView,
  TimerConfigView: mockView,
  OperationLogView: mockView,
  SecurityAuditLogView: mockView,
  ErrorLogView: mockView,
  PermissionAuditLogView: mockView,
  EventLogListView: mockView,
  AppLogView: mockView,
}));

function createAuthStoreFixture(overrides: Record<string, unknown> = {}) {
  return {
    isAuthenticated: false,
    sessionRestored: false,
    restoreSession: vi.fn(async () => undefined),
    user: null,
    permissions: [] as string[],
    ...overrides,
  };
}

function createMenuStoreFixture(overrides: Record<string, unknown> = {}) {
  return {
    loaded: false,
    loadMenu: vi.fn(async () => undefined),
    ...overrides,
  };
}

async function loadRouter(mode?: string) {
  vi.resetModules();
  createRouterSpy.mockClear();
  capturedRouterOptions = undefined;
  capturedBeforeEach = undefined;
  capturedAfterEach = undefined;
  if (mode === undefined) {
    vi.unstubAllEnvs();
  } else {
    vi.stubEnv('VITE_PRODUCT_MODE', mode);
  }
  return import('../router/index');
}

function topLevelPaths() {
  return capturedRouterOptions.routes.map((route: any) => route.path);
}

function rootRoute() {
  return capturedRouterOptions.routes.find((route: any) => route.path === '/');
}

beforeEach(() => {
  mockDebugSkipAuth = false;
  mockAuthStore = createAuthStoreFixture();
  mockMenuStore = createMenuStoreFixture();
  documentTitleFixture.title = '';
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('host router - application shell', () => {
  it('keeps both scada and data routes in full mode', async () => {
    await loadRouter('full');

    expect(topLevelPaths(), 'full mode must expose editor, preview and system routes').toEqual(
      expect.arrayContaining(['/login', '/', '/preview', '/mobile-preview/preview', '/system']),
    );
    expect(rootRoute().component, 'full mode root must use the application layout').toBeDefined();
    expect(rootRoute().redirect, 'full mode root must not redirect away from the layout').toBeUndefined();
  });

  it('loads only scada routes in scada mode', async () => {
    await loadRouter('scada');

    expect(topLevelPaths(), 'scada mode must expose preview routes').toEqual(
      expect.arrayContaining(['/login', '/', '/preview', '/mobile-preview/preview']),
    );
    expect(topLevelPaths(), 'scada mode must hide data-platform routes').not.toContain('/system');
    expect(rootRoute().component, 'scada mode root must render the editor shell').toBeDefined();
  });

  it('loads only data routes and redirects root in data mode', async () => {
    await loadRouter('data');

    expect(topLevelPaths(), 'data mode must expose the system route').toContain('/system');
    expect(topLevelPaths(), 'data mode must hide preview routes').not.toContain('/preview');
    expect(rootRoute().redirect, 'data mode root must redirect to system home').toBe('/system');
  });

  it('falls back to full mode for an invalid product mode', async () => {
    await loadRouter('unsupported-mode');

    expect(topLevelPaths(), 'invalid modes must retain both subsystems').toEqual(
      expect.arrayContaining(['/preview', '/system']),
    );
  });

  it('registers a catch-all route that redirects to system home', async () => {
    await loadRouter('full');

    const catchAll = capturedRouterOptions.routes.find((route: any) => route.path === '/:catchAll(.*)*');
    expect(catchAll, 'catch-all route must exist').toBeDefined();
    expect(catchAll.redirect, 'unmatched paths must redirect to /system').toBe('/system');
  });

  it('maps key system paths to permission codes', async () => {
    const { ROUTE_PERMISSIONS } = await loadRouter('full');

    expect(ROUTE_PERMISSIONS['/system/projects'], 'projects route must require PROJECT_VIEW').toBe(permissionCodesFixture.PROJECT_VIEW);
    expect(ROUTE_PERMISSIONS['/system/devices'], 'devices route must require DEVICE_VIEW').toBe(permissionCodesFixture.DEVICE_VIEW);
    expect(ROUTE_PERMISSIONS['/system/settings'], 'settings route must require SYSTEM_SETTINGS').toBe(permissionCodesFixture.SYSTEM_SETTINGS);
    expect(ROUTE_PERMISSIONS['/system/script-templates'], 'script templates must require SCRIPT_VIEW').toBe(permissionCodesFixture.SCRIPT_VIEW);
  });

  it('checks exact, wildcard, parent and unmapped permissions', async () => {
    const { canAccessByPermission } = await loadRouter('full');

    expect(canAccessByPermission('/system', []), 'system home must be public').toBe(true);
    expect(canAccessByPermission('/editor/project-1', []), 'non-system routes must be public').toBe(true);
    expect(canAccessByPermission('/system/projects', [permissionCodesFixture.PROJECT_VIEW]), 'exact permission must grant access').toBe(true);
    expect(canAccessByPermission('/system/projects', []), 'missing exact permission must deny access').toBe(false);
    expect(canAccessByPermission('/system/settings', [permissionCodesFixture.ALL]), 'wildcard must grant access').toBe(true);
    expect(canAccessByPermission('/system/devices/device-1', [permissionCodesFixture.DEVICE_VIEW]), 'detail path must inherit parent permission').toBe(true);
    expect(canAccessByPermission('/system/devices/device-1', []), 'detail path must deny without parent permission').toBe(false);
    expect(canAccessByPermission('/system/unmapped', []), 'unmapped system paths must be allowed').toBe(true);
  });

  it('redirects unauthenticated protected routes to login after session restore', async () => {
    await loadRouter('full');
    const next = vi.fn();
    mockAuthStore = createAuthStoreFixture({
      restoreSession: vi.fn(async () => undefined),
    });

    await capturedBeforeEach({ path: '/system', meta: { requiresAuth: true } }, {}, next);

    expect(mockAuthStore.restoreSession, 'session restore must be attempted').toHaveBeenCalledTimes(1);
    expect(next, 'unauthenticated user must be redirected to login').toHaveBeenCalledWith('/login');
  });

  it('does not retry session restore when it was already attempted', async () => {
    await loadRouter('full');
    const next = vi.fn();
    mockAuthStore = createAuthStoreFixture({
      sessionRestored: true,
      restoreSession: vi.fn(async () => undefined),
    });

    await capturedBeforeEach({ path: '/system', meta: { requiresAuth: true } }, {}, next);

    expect(mockAuthStore.restoreSession, 'restore must be skipped').not.toHaveBeenCalled();
    expect(next, 'unauthenticated user must still be redirected').toHaveBeenCalledWith('/login');
  });

  it('redirects authenticated guests to the system home', async () => {
    await loadRouter('full');
    const next = vi.fn();
    mockAuthStore = createAuthStoreFixture({
      isAuthenticated: true,
      user: { id: 1 },
    });

    await capturedBeforeEach({ path: '/login', meta: { guest: true } }, {}, next);

    expect(next, 'authenticated guest route must redirect to home').toHaveBeenCalledWith('/system');
  });

  it('bypasses authentication entirely in debug mode', async () => {
    await loadRouter('full');
    mockDebugSkipAuth = true;
    const guestNext = vi.fn();
    const protectedNext = vi.fn();

    await capturedBeforeEach({ path: '/login', meta: { guest: true } }, {}, guestNext);
    await capturedBeforeEach({ path: '/system', meta: { requiresAuth: true } }, {}, protectedNext);

    expect(guestNext, 'guest route must redirect in debug mode').toHaveBeenCalledWith('/system');
    expect(protectedNext, 'protected route must pass in debug mode').toHaveBeenCalledWith();
    expect(mockAuthStore.restoreSession, 'debug mode must not use the auth store').not.toHaveBeenCalled();
  });

  it('redirects users without the required permission to system home', async () => {
    await loadRouter('full');
    const next = vi.fn();
    mockAuthStore = createAuthStoreFixture({
      isAuthenticated: true,
      user: { id: 1 },
      permissions: [],
    });

    await capturedBeforeEach(
      { path: '/system/settings', meta: { requiresAuth: true } },
      {},
      next,
    );

    expect(mockMenuStore.loadMenu, 'menu permissions must be loaded once').toHaveBeenCalledTimes(1);
    expect(next, 'insufficient permissions must redirect to system home').toHaveBeenCalledWith('/system');
  });

  it('allows navigation when the user has the required permission', async () => {
    await loadRouter('full');
    const next = vi.fn();
    mockAuthStore = createAuthStoreFixture({
      isAuthenticated: true,
      user: { id: 1 },
      permissions: [permissionCodesFixture.SYSTEM_SETTINGS],
    });
    mockMenuStore = createMenuStoreFixture({ loaded: true });

    await capturedBeforeEach(
      { path: '/system/settings', meta: { requiresAuth: true } },
      {},
      next,
    );

    expect(mockMenuStore.loadMenu, 'loaded menus must not be fetched again').not.toHaveBeenCalled();
    expect(next, 'authorized navigation must continue').toHaveBeenCalledWith();
  });

  it('updates the browser title from the afterEach hook', async () => {
    await loadRouter('full');
    vi.stubGlobal('document', documentTitleFixture);

    await capturedAfterEach({ path: '/system/devices' });
    expect(documentTitleFixture.title, 'data routes must use the data title').toBe('SS-DATA');

    await capturedAfterEach({ path: '/editor/preview-project' });
    expect(documentTitleFixture.title, 'editor routes must use the editor title').toBe('SS-SCADA Editor');

    await capturedAfterEach({ path: '/login' });
    expect(documentTitleFixture.title, 'fallback routes must use the editor title').toBe('SS-SCADA Editor');
  });

  it('resolves mode-specific route trees and the catch-all fallback', async () => {
    await loadRouter('scada');
    expect(topLevelPaths(), 'scada tree must contain editor children').toContain('/');
    expect(rootRoute().children.map((route: any) => route.name), 'scada root must contain editor views').toEqual(
      expect.arrayContaining(['editor', 'editor-project', 'editor-canvas-template']),
    );

    await loadRouter('data');
    expect(topLevelPaths(), 'data tree must contain system management').toContain('/system');
    expect(rootRoute().children, 'data root must be a redirect without children').toBeUndefined();

    await loadRouter('full');
    const catchAll = capturedRouterOptions.routes.find((route: any) => route.path === '/:catchAll(.*)*');
    expect(catchAll, 'full tree must keep the catch-all route').toBeDefined();
  });
});
