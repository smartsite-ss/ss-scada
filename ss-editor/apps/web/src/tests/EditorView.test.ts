// Copyright (c) 2025 Smart Site Team
// Regression tests for the three EditorView preview entry points.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { parse } from 'vue/compiler-sfc';
import { transformWithEsbuild } from 'vite';
import { computed, nextTick, ref, watch } from 'vue';

const editorViewPath = fileURLToPath(new URL('../views/EditorView.vue', import.meta.url));

const previewProjectFixture = 'preview-project';
const previewTemplateFixture = 'template-42';
const previewPageIdFixture = 'page-7';
const previewPageNameFixture = 'Overview Map';
const previewGroupIdFixture = 'group-3';
const previewGroupNameFixture = 'Control Room';
const previewBaseFixture = '/scada-shell/';
const previewOriginFixture = 'https://scada.example.test';
const graphicBindingsFixture = { bindings: [{ graphicId: 'graphic-1', tagId: 'tag-1' }] };

const mockKeyboardContext = { GLOBAL: 'global', PREVIEW: 'preview' };
const mockKeyboardService = {
  setContext: vi.fn(),
  registerKey: vi.fn(),
  startListening: vi.fn(),
  stopListening: vi.fn(),
  unregisterContext: vi.fn(),
};
const mockEventBus = { on: vi.fn(), off: vi.fn() };
const mockEvents = {
  GRAPHIC_ADDED: 'graphic-added',
  GRAPHIC_REMOVED: 'graphic-removed',
  GRAPHIC_UPDATED: 'graphic-updated',
};
const mockStateService = { setEditMode: vi.fn() };
const mockMessageService = { showWarning: vi.fn(), showSaveSuccess: vi.fn() };
const mockPageApi = { savePage: vi.fn(async () => ({})) };
const mockProjectApi = { fetchProject: vi.fn(async () => ({})) };
const mockShowAlert = vi.fn(async () => undefined);
const mockShowConfirm = vi.fn(async () => true);
const mockSaveAllPagesData = vi.fn(async () => undefined);
const mockSavePreviewData = vi.fn();
const mockInitDataSourceLifecycle = vi.fn(async () => undefined);
const mockDestroyDataSourceLifecycle = vi.fn(async () => undefined);
const mockBuildGraphicBindingsFromPage = vi.fn(() => graphicBindingsFixture);
const mockOpenWindow = vi.fn();
const mockRouteState: { params: Record<string, string>; query: Record<string, string> } = {
  params: {},
  query: {},
};

class MockFormatPainterManager {
  onModeChange(): void {}
  isActive(): boolean {
    return false;
  }
  activate(): void {}
  deactivate(): void {}
}

function createPageFixture() {
  const data = {
    id: previewPageIdFixture,
    name: previewPageNameFixture,
    width: 1024,
    height: 768,
    graphics: [],
  };
  return {
    id: previewPageIdFixture,
    name: previewPageNameFixture,
    width: data.width,
    height: data.height,
    dataSource: { variables: [], bindings: [] },
    toJSON: vi.fn(() => ({ ...data })),
    toJSONAsync: vi.fn(async () => ({ ...data })),
  };
}

const mockPageStore = {
  currentPage: createPageFixture(),
  pages: [] as any[],
  closedPageIds: [] as string[],
  selectedGraphicIds: [] as string[],
  pageGroupMap: { [previewPageIdFixture]: previewGroupIdFixture } as Record<string, string>,
  pageGroups: [{ id: previewGroupIdFixture, name: previewGroupNameFixture }],
};

const coreMock = {
  useTheme: () => ({ themeStyles: {} }),
  useConfigStore: () => ({
    ui: {},
    autoSave: {},
    updateUIConfig: vi.fn(),
  }),
  usePageStore: () => mockPageStore,
  useTemplateStore: () => ({
    systemTemplates: [],
    projectTemplates: [],
    configMode: 'copy',
    loadTemplates: vi.fn(async () => undefined),
    loadSystemTemplates: vi.fn(async () => undefined),
    updateTemplate: vi.fn(async () => true),
    findTemplate: vi.fn(() => undefined),
  }),
  keyboardService: mockKeyboardService,
  KeyboardContext: mockKeyboardContext,
  eventBus: mockEventBus,
  Events: mockEvents,
  savePreviewData: mockSavePreviewData,
  saveAllPagesData: mockSaveAllPagesData,
  i18n: { global: { t: (key: string) => key } },
  FormatPainterManager: MockFormatPainterManager,
  MessageService: mockMessageService,
  BasePage: class MockBasePage {},
  stateService: mockStateService,
  normalizeTemplateGraphics: vi.fn((graphics: unknown) => graphics),
  GraphicFactory: { createGraphic: vi.fn() },
  BindingManager: { getInstance: () => ({ bind: vi.fn(), unbind: vi.fn() }) },
};

const editorMock = {
  showAlert: mockShowAlert,
  showConfirm: mockShowConfirm,
  useGraphic: () => ({
    alignLeft: vi.fn(),
    alignRight: vi.fn(),
    alignTop: vi.fn(),
    alignBottom: vi.fn(),
    alignCenter: vi.fn(),
    alignMiddle: vi.fn(),
    distributeHorizontal: vi.fn(),
    distributeVertical: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    exportPage: vi.fn(),
  }),
  useProjectSave: () => ({
    initSaveService: vi.fn(),
    saveProject: vi.fn(async () => undefined),
    restoreProject: vi.fn(async () => undefined),
    scheduleAutoSave: vi.fn(),
    setAutoSaveEnabled: vi.fn(),
    setAutoSaveInterval: vi.fn(),
  }),
  useProjectData: () => ({
    collectProjectData: vi.fn(() => ({})),
    restorePagesToStore: vi.fn(() => []),
  }),
};

const systemMock = {
  pageApi: mockPageApi,
  projectApi: mockProjectApi,
  useProjectStore: () => ({ fetchProject: vi.fn(async () => ({})) }),
};

const moduleMocks: Record<string, unknown> = {
  vue: {
    computed,
    nextTick,
    ref,
    watch,
    onMounted: vi.fn(),
    onUnmounted: vi.fn(),
  },
  'vue-router': {
    useRoute: () => mockRouteState,
    useRouter: () => ({ push: vi.fn() }),
  },
  '@scada-editor/core': coreMock,
  '@scada-editor/editor': editorMock,
  '@scada-editor/system': systemMock,
  '../services/projectSaveService': {
    createProjectSaveService: vi.fn(() => ({})),
    loadPageData: vi.fn(async () => null),
  },
  '../composables/useDataSourceLifecycle': {
    useDataSourceLifecycle: () => ({
      initDataSourceLifecycle: mockInitDataSourceLifecycle,
      destroyDataSourceLifecycle: mockDestroyDataSourceLifecycle,
    }),
    buildGraphicBindingsFromPage: mockBuildGraphicBindingsFromPage,
  },
};

function mockedRequire(specifier: string): unknown {
  if (!(specifier in moduleMocks)) {
    throw new Error(`Unexpected module request: ${specifier}`);
  }
  return moduleMocks[specifier];
}

async function createEditorViewHarness(options: {
  routeParams?: Record<string, string>;
  routeQuery?: Record<string, string>;
  currentPage?: any;
} = {}) {
  vi.clearAllMocks();
  mockRouteState.params = { projectId: previewProjectFixture, ...(options.routeParams || {}) };
  mockRouteState.query = options.routeQuery || {};
  const page = options.currentPage === undefined ? createPageFixture() : options.currentPage;
  mockPageStore.currentPage = page;
  mockPageStore.pages = page ? [page] : [];
  mockPageStore.closedPageIds = [];
  mockPageStore.selectedGraphicIds = [];
  mockPageStore.pageGroupMap = page
    ? { [page.id]: previewGroupIdFixture }
    : {};
  mockOpenWindow.mockReturnValue({ closed: false });

  const source = readFileSync(editorViewPath, 'utf8');
  const { descriptor } = parse(source, { filename: editorViewPath });
  if (!descriptor.scriptSetup) {
    throw new Error('EditorView.vue has no script setup block');
  }
  const transformed = await transformWithEsbuild(descriptor.scriptSetup.content, editorViewPath, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2020',
  });
  const runtimeCode = transformed.code.replace(
    'const import_meta = {};',
    'const import_meta = __importMeta;',
  );
  const moduleStub = { exports: {} as Record<string, unknown> };
  const factory = new Function(
    'require',
    '__importMeta',
    'module',
    'exports',
    `${runtimeCode}\nreturn {
      preview,
      closePreview,
      previewInNewTab,
      showPreview,
      pageStore,
      destroyDataSourceLifecycle,
      initDataSourceLifecycle,
    };`,
  );

  return factory(
    mockedRequire,
    { env: { BASE_URL: previewBaseFixture } },
    moduleStub,
    moduleStub.exports,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('EditorView preview entry points', () => {
  it('destroys edit-mode data sources before rebuilding preview bindings', async () => {
    vi.stubGlobal('window', {
      location: { origin: previewOriginFixture },
      open: mockOpenWindow,
    });
    const harness = await createEditorViewHarness();

    await harness.preview();

    expect(mockDestroyDataSourceLifecycle, 'preview must clear edit-mode bindings first').toHaveBeenCalledTimes(1);
    expect(mockInitDataSourceLifecycle, 'preview must rebuild bindings once').toHaveBeenCalledTimes(1);
    expect(
      mockDestroyDataSourceLifecycle.mock.invocationCallOrder[0],
      'destroy must run before init',
    ).toBeLessThan(mockInitDataSourceLifecycle.mock.invocationCallOrder[0]);
    expect(mockBuildGraphicBindingsFromPage, 'bindings must be rebuilt from the current page').toHaveBeenCalledWith(harness.pageStore.currentPage);
    expect(harness.pageStore.currentPage.dataSource.graphicBindings, 'rebuilt bindings must be stored on the page').toEqual(graphicBindingsFixture);
    expect(mockInitDataSourceLifecycle, 'init must receive the page and project context').toHaveBeenCalledWith(
      harness.pageStore.currentPage,
      previewProjectFixture,
      'EditorView',
    );
    expect(harness.showPreview.value, 'modal preview must be visible').toBe(true);
    expect(mockKeyboardService.setContext, 'preview keyboard context must be active').toHaveBeenCalledWith(mockKeyboardContext.PREVIEW);
  });

  it('restores edit-mode bindings and global keyboard context when preview closes', async () => {
    vi.stubGlobal('window', {
      location: { origin: previewOriginFixture },
      open: mockOpenWindow,
    });
    const harness = await createEditorViewHarness();
    await harness.preview();
    vi.clearAllMocks();

    await harness.closePreview();

    expect(harness.showPreview.value, 'modal preview must be hidden').toBe(false);
    expect(mockDestroyDataSourceLifecycle, 'preview bindings must be cleared').toHaveBeenCalledTimes(1);
    expect(mockInitDataSourceLifecycle, 'edit-mode bindings must be restored').toHaveBeenCalledTimes(1);
    expect(mockInitDataSourceLifecycle, 'restored bindings must use the project context').toHaveBeenCalledWith(
      harness.pageStore.currentPage,
      previewProjectFixture,
      'EditorView',
    );
    expect(mockKeyboardService.setContext, 'global keyboard context must be restored').toHaveBeenCalledWith(mockKeyboardContext.GLOBAL);
  });

  it('builds a template preview URL from the deployment base path', async () => {
    vi.stubGlobal('window', {
      location: { origin: previewOriginFixture },
      open: mockOpenWindow,
    });
    const harness = await createEditorViewHarness({
      routeParams: {
        projectId: previewProjectFixture,
        canvasTemplateId: previewTemplateFixture,
      },
      routeQuery: { projectId: 'template-project' },
    });

    await harness.previewInNewTab();

    expect(mockOpenWindow, 'template preview must open one tab').toHaveBeenCalledTimes(1);
    expect(mockOpenWindow.mock.calls[0][0], 'template URL must omit the project id').toBe(
      `${previewOriginFixture}${previewBaseFixture}preview?mode=template&pageName=Overview%20Map`,
    );
    expect(mockPageApi.savePage, 'template preview must not save to the backend').not.toHaveBeenCalled();
    expect(mockSaveAllPagesData, 'all pages must be cached for template preview').toHaveBeenCalledTimes(1);
  });

  it('builds a project preview URL with the current page group', async () => {
    vi.stubGlobal('window', {
      location: { origin: previewOriginFixture },
      open: mockOpenWindow,
    });
    const harness = await createEditorViewHarness();
    const currentPage = harness.pageStore.currentPage;

    await harness.previewInNewTab();

    expect(currentPage.toJSONAsync, 'current page must be serialized asynchronously').toHaveBeenCalledTimes(1);
    expect(mockPageApi.savePage, 'project preview must persist the current page').toHaveBeenCalledWith(
      previewProjectFixture,
      previewPageNameFixture,
      await currentPage.toJSONAsync.mock.results[0].value,
      previewGroupNameFixture,
    );
    expect(mockOpenWindow, 'project preview must open one tab').toHaveBeenCalledTimes(1);
    expect(mockOpenWindow.mock.calls[0][0], 'project URL must include project, page and group').toBe(
      `${previewOriginFixture}${previewBaseFixture}preview?projectId=preview-project&pageName=Overview%20Map&group=Control%20Room`,
    );
  });

  it('shows a blocked-tab alert when window.open returns null', async () => {
    vi.stubGlobal('window', {
      location: { origin: previewOriginFixture },
      open: mockOpenWindow,
    });
    const harness = await createEditorViewHarness();
    mockOpenWindow.mockReturnValue(null);

    await harness.previewInNewTab();

    expect(mockShowAlert, 'blocked popup must be reported').toHaveBeenCalledWith(
      'editor.previewTabBlocked',
      'editor.alertTitle.info',
      'info',
    );
  });

  it('shows a prompt instead of opening a tab when no page is selected', async () => {
    vi.stubGlobal('window', {
      location: { origin: previewOriginFixture },
      open: mockOpenWindow,
    });
    const harness = await createEditorViewHarness({ currentPage: null });

    await harness.previewInNewTab();

    expect(mockShowAlert, 'missing page must be reported').toHaveBeenCalledWith(
      'editor.selectPageFirst',
      'editor.alertTitle.info',
      'info',
    );
    expect(mockOpenWindow, 'no tab must open without a page').not.toHaveBeenCalled();
  });
});
