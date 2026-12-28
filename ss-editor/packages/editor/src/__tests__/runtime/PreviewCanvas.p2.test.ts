// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { reactive, nextTick } from 'vue';
import { shallowMount, flushPromises, type VueWrapper } from '@vue/test-utils';

const h = vi.hoisted(() => ({
  pageStore: null as any,
  wsStore: null as any,
  pageDsStore: null as any,
  pageApi: { readPage: vi.fn() } as any,
  loadImageWithAuth: vi.fn() as any,
  theme: { getCurrentThemeName: () => 'dark', setTheme: vi.fn() },
  invalidateThemeCache: vi.fn(),
  saveServiceManager: { isInitialized: () => false, load: vi.fn() },
  loadAllPagesData: vi.fn(async () => [] as any[]),
  extractTagIds: vi.fn(() => [] as string[]),
  readTagSnapshot: vi.fn(),
  buildSourceSummary: vi.fn(() => ({ lastValue: null, updatedAt: null, quality: 'uncertain' })),
  eventBusHandlers: new Map<string, any>(),
  eventBusUnsubscribers: new Map<string, any>(),
  eventBusOn: vi.fn(),
  backendInstances: [] as any[],
  carouselInstances: [] as any[],
  observers: [] as any[],
  dataSourceManager: { initialized: false } as any,
  scriptHandlers: [] as any[],
}));

vi.mock('@scada-editor/core', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();

  class MockEnterAnimationEngine {
    destroy = vi.fn();
  }

  class MockCanvas2DBackend {
    options: any;
    setScale = vi.fn();
    setScaleXY = vi.fn();
    setPan = vi.fn();
    resize = vi.fn();
    clear = vi.fn();
    destroy = vi.fn();
    update = vi.fn();
    render = vi.fn();
    remove = vi.fn();
    getGraphic = vi.fn(() => null);
    getStats = vi.fn(() => ({ graphics: 0 }));
    constructor(_el: any, options: any) {
      this.options = options;
      h.backendInstances.push(this);
    }
  }

  class MockCarouselManager {
    config: any;
    builtPages: any[] = [];
    buildCarouselPages = vi.fn((pages: any[]) => {
      this.builtPages = pages;
    });
    getState = vi.fn(() => ({
      isRunning: false,
      isPaused: false,
      currentIndex: 0,
      elapsedTime: 0,
      carouselPages: this.builtPages,
    }));
    start = vi.fn();
    play = vi.fn();
    pause = vi.fn();
    resume = vi.fn();
    previous = vi.fn();
    next = vi.fn();
    goTo = vi.fn();
    updateConfig = vi.fn();
    destroy = vi.fn();
    constructor(config: any) {
      this.config = config;
      h.carouselInstances.push(this);
    }
  }

  return {
    ...actual,
    usePageStore: () => h.pageStore,
    i18n: { global: { t: (key: string) => key } },
    ZoomManager: {
      calculateScaleByMode: vi.fn((mode: string, pw: number, ph: number, cw: number, ch: number) => {
        if (mode === 'fitWidth') return { fitMode: 'fitWidth', scale: (cw / pw) * 100 };
        if (mode === 'fitHeight') return { fitMode: 'fitHeight', scale: (ch / ph) * 100 };
        return { fitMode: 'contain', scale: Math.min(cw / pw, ch / ph) * 100 };
      }),
    },
    defaultAutoFitConfig: actual.defaultAutoFitConfig ?? {},
    EnterAnimationEngine: MockEnterAnimationEngine,
    Canvas2DBackend: MockCanvas2DBackend,
    ScriptEngine: {
      getInstance: () => ({
        setGraphicChangeHandler: vi.fn((handler: any) => {
          if (handler) h.scriptHandlers.push(handler);
        }),
      }),
    },
    themeManager: h.theme,
    invalidateThemeCache: h.invalidateThemeCache,
    resolveAssetPath: (src: string) => src,
    saveServiceManager: h.saveServiceManager,
    CarouselManager: MockCarouselManager,
    DEFAULT_CAROUSEL_CONFIG: actual.DEFAULT_CAROUSEL_CONFIG ?? {
      enabled: false,
      autoStart: false,
      interval: 5000,
      transition: 'none',
      showSinglePage: false,
    },
    loadAllPagesData: h.loadAllPagesData,
    extractTagIds: h.extractTagIds,
    readTagSnapshot: h.readTagSnapshot,
    buildSourceSummary: h.buildSourceSummary,
    ScadaDataManager: {
      eventBus: {
        on: (event: string, handler: any) => {
          h.eventBusHandlers.set(event, handler);
          const unsubscribe = vi.fn();
          h.eventBusUnsubscribers.set(event, unsubscribe);
          return unsubscribe;
        },
      },
      get dataSourceManager() {
        return h.dataSourceManager;
      },
    },
  };
});

vi.mock('@scada-editor/system', () => ({
  pageApi: h.pageApi,
  useWsStore: () => h.wsStore,
  usePageDataSourceStore: () => h.pageDsStore,
}));

vi.mock('../../utils/loadImageWithAuth', () => ({
  loadImageWithAuth: (...args: any[]) => h.loadImageWithAuth(...args),
}));

import PreviewCanvas from '../../runtime/PreviewCanvas.vue';

function makeStub(name: string, props: string[], emits: string[] = [], extra: Record<string, any> = {}) {
  return {
    name,
    props,
    emits,
    template: `<div class="stub-${name.toLowerCase()}" />`,
    ...extra,
  };
}

const ZoomSliderStub = makeStub('ZoomSlider', ['modelValue', 'usePageScale', 'minScale', 'maxScale', 'disabled'], ['update:modelValue', 'scale-change']);
const DebugPanelStub = makeStub(
  'DebugPanel',
  ['visible', 'diagnosticInfo', 'showOverlay', 'fitMode', 'zoom', 'panX', 'panY', 'canvasWidth', 'canvasHeight', 'graphicsCount', 'backendExists'],
  ['close', 'run-diagnostic', 'toggle-overlay', 'refresh-page', 'change-fit-mode'],
);
const ContextMenuUIStub = makeStub('ContextMenuUI', ['visible', 'x', 'y', 'items'], ['close', 'item-click']);
const RuntimeDataPanelStub = makeStub('RuntimeDataPanel', ['visible', 'sources', 'wsConnected'], ['close', 'refresh']);
const ThemeSelectorPanelStub = makeStub('ThemeSelectorPanel', ['visible', 'currentTheme'], ['close', 'select']);
const PerformancePanelStub = makeStub('PerformancePanel', ['visible'], ['close']);
const StatisticsPanelStub = makeStub('StatisticsPanel', ['visible'], ['close']);
const ScriptMonitorDialogStub = makeStub('ScriptMonitorDialog', ['visible'], ['close']);
const CarouselControlsStub = makeStub('CarouselControls', ['visible', 'state', 'interval'], ['play', 'pause', 'previous', 'next', 'go-to']);
const CarouselIndicatorStub = makeStub('CarouselIndicator', ['visible', 'pages', 'currentIndex'], ['go-to']);
const CarouselSettingsPanelStub = makeStub('CarouselSettingsPanel', ['visible', 'config', 'allPages'], ['close', 'save']);

const updateCanvasOffset = vi.fn();
function makeContainerStub(name: string) {
  return makeStub(
    name,
    ['sortedGraphics', 'zoom', 'zoomY', 'panX', 'panY', 'canvasEl', 'mode'],
    [],
    { methods: { updateCanvasOffset } },
  );
}

const VueComponentsContainerStub = makeContainerStub('VueComponentsContainer');
const SvgComponentsContainerStub = makeContainerStub('SvgComponentsContainer');
const CssComponentsContainerStub = makeContainerStub('CssComponentsContainer');
const ThreeComponentsContainerStub = makeContainerStub('ThreeComponentsContainer');

const stubs = {
  ZoomSlider: ZoomSliderStub,
  VueComponentsContainer: VueComponentsContainerStub,
  SvgComponentsContainer: SvgComponentsContainerStub,
  CssComponentsContainer: CssComponentsContainerStub,
  ThreeComponentsContainer: ThreeComponentsContainerStub,
  RuntimeDataPanel: RuntimeDataPanelStub,
  ThemeSelectorPanel: ThemeSelectorPanelStub,
  PerformancePanel: PerformancePanelStub,
  StatisticsPanel: StatisticsPanelStub,
  ContextMenuUI: ContextMenuUIStub,
  ScriptMonitorDialog: ScriptMonitorDialogStub,
  DebugPanel: DebugPanelStub,
  CarouselControls: CarouselControlsStub,
  CarouselIndicator: CarouselIndicatorStub,
  CarouselSettingsPanel: CarouselSettingsPanelStub,
};

class MockResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  constructor(public callback: ResizeObserverCallback) {
    h.observers.push(this);
  }
}

function makePage(overrides: Record<string, any> = {}) {
  return {
    id: 'p1',
    name: 'Main',
    projectId: 'proj-1',
    width: 1600,
    height: 1200,
    fitMode: 'contain',
    backgroundColor: '#ffffff',
    backgroundImage: '',
    graphics: [] as any[],
    startTimers: vi.fn(),
    stopTimers: vi.fn(),
    ...overrides,
  };
}

function setupStores(pageOverrides: Record<string, any> = {}, storeOverrides: Record<string, any> = {}) {
  const page = reactive(makePage(pageOverrides));
  h.pageStore = reactive({
    currentPage: page,
    currentPageId: page.id,
    pages: [
      { id: 'p1', name: 'Main' },
      { id: 'p2', name: 'Second' },
    ],
    scaleMin: 50,
    scaleMax: 200,
    setPageMode: vi.fn(),
    setCurrentPage: vi.fn(),
    ...storeOverrides,
  });
  h.wsStore = reactive({
    isConnected: false,
    tagFlushVersion: 0,
    tagValues: new Map<string, any>(),
    connect: vi.fn().mockResolvedValue(undefined),
    subscribeTags: vi.fn(),
  });
  h.pageDsStore = {
    variables: [] as any[],
    currentFetchResult: null as any,
  };
  h.backendInstances = [];
  h.carouselInstances = [];
  h.observers = [];
  h.scriptHandlers = [];
  h.eventBusHandlers = new Map();
  h.eventBusUnsubscribers = new Map();
  h.dataSourceManager = { initialized: false };
  return page;
}

let wrappers: VueWrapper<any>[] = [];

function mountPreview(props: Record<string, any> = {}) {
  const wrapper = shallowMount(PreviewCanvas, {
    props: { autoSize: false, ...props },
    global: {
      mocks: { $t: (key: string) => key },
      stubs,
    },
  });
  wrappers.push(wrapper);
  return wrapper;
}

async function settle() {
  await nextTick();
  await flushPromises();
  await nextTick();
  await flushPromises();
}

function backend() {
  return h.backendInstances[h.backendInstances.length - 1];
}

function createFakeContext() {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    drawImage: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
  };
}

function menuItems(wrapper: VueWrapper<any>) {
  return wrapper.findComponent(ContextMenuUIStub).props('items') as Array<{ id: string; label: string }>;
}

async function clickMenuItem(wrapper: VueWrapper<any>, id: string) {
  wrapper.findComponent(ContextMenuUIStub).vm.$emit('item-click', { id, label: id });
  await settle();
}

describe('PreviewCanvas P2 component behavior', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', MockResizeObserver);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(createFakeContext() as any);
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 });
    h.pageApi.readPage = vi.fn();
    h.loadImageWithAuth = vi.fn();
    h.invalidateThemeCache.mockReset();
    h.extractTagIds.mockReturnValue([]);
    h.buildSourceSummary.mockReturnValue({ lastValue: null, updatedAt: null, quality: 'uncertain' });
    h.saveServiceManager.isInitialized = () => false;
    h.saveServiceManager.load.mockReset();
    updateCanvasOffset.mockReset();
  });

  afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers = [];
    window.history.replaceState({}, '', '/');
    delete (HTMLElement.prototype as any).clientWidth;
    delete (HTMLElement.prototype as any).clientHeight;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('rendering and controls', () => {
    it('should render the canvas, four graphic containers and runtime panels', async () => {
      setupStores();
      const wrapper = mountPreview();
      await settle();

      expect(wrapper.find('.preview-canvas-container').exists()).toBe(true);
      expect(wrapper.find('canvas.preview-canvas').exists()).toBe(true);
      expect(wrapper.find('.stub-vuecomponentscontainer').exists()).toBe(true);
      expect(wrapper.find('.stub-svgcomponentscontainer').exists()).toBe(true);
      expect(wrapper.find('.stub-csscomponentscontainer').exists()).toBe(true);
      expect(wrapper.find('.stub-threecomponentscontainer').exists()).toBe(true);
      expect(wrapper.find('.preview-controls').exists()).toBe(true);
      expect(wrapper.findComponent(ZoomSliderStub).exists()).toBe(true);
      expect(wrapper.find('.fit-mode-badge').exists()).toBe(true);
      expect(wrapper.find('.zoom-button').exists()).toBe(true);
    });

    it('should hide controls and add the no-controls class when showControls is false', async () => {
      setupStores();
      const wrapper = mountPreview({ showControls: false });
      await settle();

      expect(wrapper.find('.preview-controls').exists()).toBe(false);
      expect(wrapper.find('.canvas-wrapper').classes()).toContain('no-controls');
    });

    it('should pass scale bounds from the page store to the zoom slider', async () => {
      setupStores({}, { scaleMin: 30, scaleMax: 250 });
      const wrapper = mountPreview();
      await settle();

      const slider = wrapper.findComponent(ZoomSliderStub);
      expect(slider.props('minScale')).toBe(30);
      expect(slider.props('maxScale')).toBe(250);
      expect(slider.props('usePageScale')).toBe(false);
    });

    it('should sort page graphics by zIndex before passing them to the containers', async () => {
      const low = { id: 'low', config: { zIndex: 1 } };
      const high = { id: 'high', config: { zIndex: 5 } };
      const noZ = { id: 'none' };
      setupStores({ graphics: [high, noZ, low] });
      const wrapper = mountPreview();
      await settle();

      const sorted = wrapper.findComponent(VueComponentsContainerStub).props('sortedGraphics') as any[];
      expect(sorted.map((g) => g.id)).toEqual(['none', 'low', 'high']);
    });
  });

  describe('fit modes and runtime adaptivity', () => {
    it('should resolve auto fit mode to stretch and fill the container', async () => {
      setupStores({ fitMode: 'auto' });
      const wrapper = mountPreview();
      await settle();

      const debug = wrapper.findComponent(DebugPanelStub);
      expect(debug.props('fitMode')).toBe('auto');
      expect(debug.props('zoom')).toBeCloseTo(0.5);
      expect(wrapper.find('.canvas-wrapper').classes()).toContain('stretch-mode');
      expect(wrapper.findComponent(ZoomSliderStub).props('disabled')).toBe(true);
      expect(wrapper.find('.fit-mode-badge').text()).toBe('auto → zoomManager.fitModes.stretch.label');

      const canvas = wrapper.find('canvas.preview-canvas');
      expect(canvas.attributes('width')).toBe('800');
      expect(canvas.attributes('height')).toBe('600');
      expect(backend().setScaleXY).toHaveBeenCalledWith(0.5, 0.5);
    });

    it('should compute contain fit with centered pan offset and sync the backend', async () => {
      setupStores({ width: 1000, height: 1000, fitMode: 'contain' });
      const wrapper = mountPreview();
      await settle();

      const debug = wrapper.findComponent(DebugPanelStub);
      expect(debug.props('fitMode')).toBe('contain');
      expect(debug.props('zoom')).toBeCloseTo(0.6);
      expect(debug.props('panX')).toBe(100);
      expect(debug.props('panY')).toBe(0);
      expect(debug.props('canvasWidth')).toBe(800);
      expect(debug.props('canvasHeight')).toBe(600);
      expect(wrapper.findComponent(ZoomSliderStub).props('modelValue')).toBeCloseTo(60);
      expect(wrapper.findComponent(ZoomSliderStub).props('disabled')).toBe(false);
      expect(wrapper.find('.fit-mode-badge').text()).toBe('zoomManager.fitModes.contain.label');

      expect(backend().setScale).toHaveBeenCalledWith(0.6);
      expect(backend().setPan).toHaveBeenCalledWith(100, 0);
      expect(backend().resize).toHaveBeenCalledWith(800, 600);
    });

    it('should expand the bitmap height in fitWidth mode when content exceeds the container', async () => {
      setupStores({ width: 1600, height: 2000, fitMode: 'fitWidth' });
      const wrapper = mountPreview();
      await settle();

      const canvas = wrapper.find('canvas.preview-canvas');
      expect(canvas.attributes('height')).toBe('1000');
      expect(canvas.attributes('width')).toBe('800');
      expect(wrapper.findComponent(DebugPanelStub).props('panX')).toBe(0);
      expect(wrapper.findComponent(DebugPanelStub).props('panY')).toBe(0);
      expect(wrapper.find('.canvas-wrapper').classes()).toContain('fit-width-mode');
    });

    it('should cap fitWidth bitmap expansion at MAX_BITMAP_SIZE and center the content', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      setupStores({ width: 1600, height: 20000, fitMode: 'fitWidth' });
      const wrapper = mountPreview();
      await settle();

      const canvas = wrapper.find('canvas.preview-canvas');
      expect(canvas.attributes('height')).toBe('600');
      expect(wrapper.findComponent(DebugPanelStub).props('panY')).toBeCloseTo((600 - 10000) / 2);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('exceeds limit 8192'));
    });

    it('should expand the bitmap width in fitHeight mode when content is wider', async () => {
      setupStores({ width: 4000, height: 600, fitMode: 'fitHeight' });
      const wrapper = mountPreview();
      await settle();

      const canvas = wrapper.find('canvas.preview-canvas');
      expect(canvas.attributes('width')).toBe('4000');
      expect(canvas.attributes('height')).toBe('600');
      expect(wrapper.findComponent(DebugPanelStub).props('panX')).toBe(0);
      expect(wrapper.find('.canvas-wrapper').classes()).toContain('fit-height-mode');
    });

    it('should cap fitHeight bitmap expansion at MAX_BITMAP_SIZE and center the content', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      setupStores({ width: 20000, height: 600, fitMode: 'fitHeight' });
      const wrapper = mountPreview();
      await settle();

      const canvas = wrapper.find('canvas.preview-canvas');
      expect(canvas.attributes('width')).toBe('800');
      expect(wrapper.findComponent(DebugPanelStub).props('panX')).toBeCloseTo((800 - 20000) / 2);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('exceeds limit 8192'));
    });

    it('should refit when the page size changes', async () => {
      const page = setupStores({ width: 1600, height: 1200, fitMode: 'contain' });
      const wrapper = mountPreview();
      await settle();
      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(0.5);

      page.width = 800;
      page.height = 600;
      await settle();

      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(1);
      expect(wrapper.findComponent(ZoomSliderStub).props('modelValue')).toBeCloseTo(100);
    });

    it('should refit when the fitMode prop changes while the page has no explicit fit mode', async () => {
      setupStores({ fitMode: undefined });
      const wrapper = mountPreview({ fitMode: 'auto' });
      await settle();
      expect(wrapper.findComponent(DebugPanelStub).props('fitMode')).toBe('auto');
      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(0.5);

      await wrapper.setProps({ fitMode: 'contain' });
      await settle();

      expect(wrapper.findComponent(DebugPanelStub).props('fitMode')).toBe('contain');
      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(0.5);
    });

    it('should allow switching the local fit mode from the context menu without persisting the page', async () => {
      const page = setupStores({ width: 1600, height: 2000, fitMode: 'auto' });
      const wrapper = mountPreview();
      await settle();
      expect(wrapper.findComponent(DebugPanelStub).props('fitMode')).toBe('auto');

      await clickMenuItem(wrapper, 'fitmode-fitWidth');

      expect(wrapper.findComponent(DebugPanelStub).props('fitMode')).toBe('fitWidth');
      expect(wrapper.findComponent(ZoomSliderStub).props('modelValue')).toBeCloseTo(50);
      expect(page.fitMode).toBe('auto');
    });

    it('should apply the selected device resolution as a contained fit', async () => {
      setupStores({ fitMode: 'contain' });
      const wrapper = mountPreview();
      await settle();

      const select = wrapper.find('.preview-controls select');
      (select.element as HTMLSelectElement).value = 'tablet';
      await select.trigger('change');
      await settle();

      const debug = wrapper.findComponent(DebugPanelStub);
      expect(debug.props('fitMode')).toBe('contain');
      expect(debug.props('zoom')).toBeCloseTo(Math.min(800 / 768, 600 / 1024));
      expect(wrapper.findComponent(ZoomSliderStub).props('modelValue')).toBeCloseTo(
        Math.min(800 / 768, 600 / 1024) * 100,
      );
    });
  });

  describe('zoom and pan interactions', () => {
    it('should zoom around the container center when the slider changes scale', async () => {
      setupStores({ width: 1600, height: 1200, fitMode: 'contain' });
      const wrapper = mountPreview();
      await settle();

      wrapper.findComponent(ZoomSliderStub).vm.$emit('scale-change', 100);
      await settle();

      const debug = wrapper.findComponent(DebugPanelStub);
      expect(debug.props('zoom')).toBeCloseTo(1);
      expect(debug.props('panX')).toBeCloseTo(-400);
      expect(debug.props('panY')).toBeCloseTo(-300);
      expect(wrapper.findComponent(ZoomSliderStub).props('modelValue')).toBeCloseTo(100);
      expect(backend().setScale).toHaveBeenLastCalledWith(1);
      expect(backend().setPan).toHaveBeenLastCalledWith(-400, -300);
    });

    it('should clamp slider zoom to the page store bounds', async () => {
      setupStores({ fitMode: 'contain' }, { scaleMin: 40, scaleMax: 180 });
      const wrapper = mountPreview();
      await settle();

      wrapper.findComponent(ZoomSliderStub).vm.$emit('scale-change', 500);
      await settle();
      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(1.8);

      wrapper.findComponent(ZoomSliderStub).vm.$emit('scale-change', 5);
      await settle();
      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(0.4);
    });

    it('should zoom in and out with Ctrl+wheel only', async () => {
      setupStores({ width: 1600, height: 1200, fitMode: 'contain' });
      const wrapper = mountPreview();
      await settle();
      const wheelTarget = wrapper.find('.canvas-wrapper');
      const wheel = async (init: { ctrlKey: boolean; deltaY: number }) => {
        wheelTarget.element.dispatchEvent(new WheelEvent('wheel', { bubbles: true, ...init }));
        await settle();
      };

      await wheel({ ctrlKey: false, deltaY: -100 });
      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(0.5);

      await wheel({ ctrlKey: true, deltaY: -100 });
      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(0.6);

      await wheel({ ctrlKey: true, deltaY: 100 });
      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(0.5);
    });

    it('should ignore Ctrl+wheel zoom when the clamped result falls below the minimum', async () => {
      setupStores({ width: 1600, height: 1200, fitMode: 'contain' }, { scaleMin: 50, scaleMax: 200 });
      const wrapper = mountPreview();
      await settle();
      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(0.5);

      wrapper.find('.canvas-wrapper').element.dispatchEvent(
        new WheelEvent('wheel', { ctrlKey: true, deltaY: 100, bubbles: true }),
      );
      await settle();
      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(0.5);
    });

    it('should ignore slider zoom and Ctrl+wheel in stretch mode', async () => {
      setupStores({ fitMode: 'stretch', width: 1600, height: 1200 });
      const wrapper = mountPreview();
      await settle();

      wrapper.findComponent(ZoomSliderStub).vm.$emit('scale-change', 150);
      wrapper.find('.canvas-wrapper').element.dispatchEvent(
        new WheelEvent('wheel', { ctrlKey: true, deltaY: -100, bubbles: true }),
      );
      await settle();

      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(0.5);
      expect(wrapper.findComponent(DebugPanelStub).props('fitMode')).toBe('stretch');
    });

    it('should return to the fitted zoom when the reset button is clicked', async () => {
      setupStores({ width: 1600, height: 1200, fitMode: 'contain' });
      const wrapper = mountPreview();
      await settle();

      wrapper.findComponent(ZoomSliderStub).vm.$emit('scale-change', 150);
      await settle();
      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(1.5);

      await wrapper.find('.zoom-button').trigger('click');
      await settle();

      expect(wrapper.findComponent(DebugPanelStub).props('zoom')).toBeCloseTo(0.5);
      expect(wrapper.findComponent(DebugPanelStub).props('panX')).toBeCloseTo(0);
      expect(wrapper.findComponent(DebugPanelStub).props('panY')).toBeCloseTo(0);
    });

    it('should pan the canvas while dragging and stop panning after mouseup', async () => {
      setupStores({ width: 1600, height: 1200, fitMode: 'contain' });
      const wrapper = mountPreview();
      await settle();
      const target = wrapper.find('.canvas-wrapper');

      await target.trigger('mousemove', { clientX: 50, clientY: 50 });
      expect(wrapper.findComponent(DebugPanelStub).props('panX')).toBeCloseTo(0);

      await target.trigger('mousedown', { clientX: 100, clientY: 100 });
      await target.trigger('mousemove', { clientX: 140, clientY: 160 });

      expect(wrapper.findComponent(DebugPanelStub).props('panX')).toBeCloseTo(40);
      expect(wrapper.findComponent(DebugPanelStub).props('panY')).toBeCloseTo(60);
      expect(backend().setPan).toHaveBeenLastCalledWith(40, 60);

      await target.trigger('mouseup');
      await target.trigger('mousemove', { clientX: 200, clientY: 200 });
      expect(wrapper.findComponent(DebugPanelStub).props('panX')).toBeCloseTo(40);
      expect(wrapper.findComponent(DebugPanelStub).props('panY')).toBeCloseTo(60);
    });

    it('should stop panning on mouseleave', async () => {
      setupStores({ fitMode: 'contain' });
      const wrapper = mountPreview();
      await settle();
      const target = wrapper.find('.canvas-wrapper');

      await target.trigger('mousedown', { clientX: 10, clientY: 10 });
      await target.trigger('mouseleave');
      await target.trigger('mousemove', { clientX: 90, clientY: 90 });

      expect(wrapper.findComponent(DebugPanelStub).props('panX')).toBeCloseTo(0);
      expect(wrapper.findComponent(DebugPanelStub).props('panY')).toBeCloseTo(0);
    });

    it('should not bind pan handlers when controls are hidden', async () => {
      setupStores({ fitMode: 'contain' });
      const wrapper = mountPreview({ showControls: false });
      await settle();
      const target = wrapper.find('.canvas-wrapper');

      await target.trigger('mousedown', { clientX: 10, clientY: 10 });
      await target.trigger('mousemove', { clientX: 90, clientY: 90 });

      expect(wrapper.findComponent(DebugPanelStub).props('panX')).toBeCloseTo(0);
      expect(wrapper.findComponent(DebugPanelStub).props('panY')).toBeCloseTo(0);
    });
  });

  describe('background image loading and rendering', () => {
    it('should resolve a relative background image to the page asset path and draw it', async () => {
      const page = setupStores({ backgroundImage: 'bg.png', backgroundColor: '#102030' });
      const fakeImage = { complete: true } as any;
      h.loadImageWithAuth.mockResolvedValue(fakeImage);
      const wrapper = mountPreview();
      await settle();

      expect(h.loadImageWithAuth).toHaveBeenCalledWith('/api/v1/projects/proj-1/pages/Main/bg.png');
      const ctx = createFakeContext();
      backend().options.onBackgroundRender(ctx);

      expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 800, 600);
      expect(ctx.drawImage).toHaveBeenCalledWith(fakeImage, 0, expect.any(Number), expect.any(Number), expect.any(Number));
      expect(page.backgroundImage).toBe('bg.png');
    });

    it('should not fill the background color when it is transparent', async () => {
      setupStores({ backgroundColor: 'transparent' });
      mountPreview();
      await settle();

      const ctx = createFakeContext();
      backend().options.onBackgroundRender(ctx);

      expect(ctx.fillRect).not.toHaveBeenCalled();
      expect(ctx.drawImage).not.toHaveBeenCalled();
    });

    it('should skip loading invalid image paths without calling the loader', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      setupStores({ backgroundImage: 'data:text/plain' });
      mountPreview();
      await settle();

      expect(h.loadImageWithAuth).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Invalid background image path'), expect.any(String));
    });

    it('should stop retrying after three failed background image loads', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const page = setupStores({ backgroundImage: 'bg.png' });
      h.loadImageWithAuth.mockRejectedValue(new Error('network'));
      mountPreview();
      await settle();
      expect(h.loadImageWithAuth).toHaveBeenCalledTimes(1);

      page.backgroundImage = '';
      await settle();
      page.backgroundImage = 'bg.png';
      await settle();
      expect(h.loadImageWithAuth).toHaveBeenCalledTimes(2);

      page.backgroundImage = '';
      await settle();
      page.backgroundImage = 'bg.png';
      await settle();
      expect(h.loadImageWithAuth).toHaveBeenCalledTimes(3);

      page.backgroundImage = '';
      await settle();
      page.backgroundImage = 'bg.png';
      await settle();
      expect(h.loadImageWithAuth).toHaveBeenCalledTimes(3);
      expect(errorSpy).toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('stopping retries'));
    });

    it('should rethrow-free when the background image watch clears the image', async () => {
      const page = setupStores({ backgroundImage: '' });
      const wrapper = mountPreview();
      await settle();

      page.backgroundImage = 'data:text/plain';
      await settle();
      page.backgroundImage = '';
      await settle();

      const ctx = createFakeContext();
      backend().options.onBackgroundRender(ctx);
      expect(ctx.drawImage).not.toHaveBeenCalled();
      expect(wrapper.find('canvas.preview-canvas').exists()).toBe(true);
    });
  });

  describe('canvas click navigation', () => {
    it('should navigate to a target page when clicking a graphic with page navigation config', async () => {
      const graphic = {
        id: 'g1',
        config: { zIndex: 1, customProps: { targetType: 'page', targetPage: 'p2' } },
        containsPoint: vi.fn(() => true),
      };
      setupStores({ graphics: [graphic] });
      const wrapper = mountPreview();
      await settle();

      await wrapper.find('canvas.preview-canvas').trigger('click', { clientX: 0, clientY: 0 });

      expect(graphic.containsPoint).toHaveBeenCalledWith(0, 0);
      expect(h.pageStore.setCurrentPage).toHaveBeenCalledWith('p2');
    });

    it('should open a target url in a new window for url navigation', async () => {
      const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      const graphic = {
        id: 'g1',
        config: { zIndex: 1, customProps: { targetType: 'url', targetUrl: 'https://example.test' } },
        containsPoint: vi.fn(() => true),
      };
      setupStores({ graphics: [graphic] });
      const wrapper = mountPreview();
      await settle();

      await wrapper.find('canvas.preview-canvas').trigger('click', { clientX: 0, clientY: 0 });

      expect(openSpy).toHaveBeenCalledWith('https://example.test', '_blank');
    });

    it('should stop at the top-most hit graphic even when it has no navigation config', async () => {
      const noneGraphic = {
        id: 'g1',
        config: { zIndex: 2 },
        containsPoint: vi.fn(() => true),
      };
      const lowerGraphic = {
        id: 'g2',
        config: { zIndex: 1, customProps: { targetType: 'page', targetPage: 'p2' } },
        containsPoint: vi.fn(() => true),
      };
      setupStores({ graphics: [noneGraphic, lowerGraphic] });
      const wrapper = mountPreview();
      await settle();

      await wrapper.find('canvas.preview-canvas').trigger('click', { clientX: 0, clientY: 0 });

      expect(noneGraphic.containsPoint).toHaveBeenCalled();
      expect(lowerGraphic.containsPoint).not.toHaveBeenCalled();
      expect(h.pageStore.setCurrentPage).not.toHaveBeenCalled();
    });

    it('should not navigate when the target page does not exist', async () => {
      const missingPageGraphic = {
        id: 'g2',
        config: { zIndex: 1, customProps: { targetType: 'page', targetPage: 'missing' } },
        containsPoint: vi.fn(() => true),
      };
      setupStores({ graphics: [missingPageGraphic] });
      const wrapper = mountPreview();
      await settle();

      await wrapper.find('canvas.preview-canvas').trigger('click', { clientX: 0, clientY: 0 });

      expect(missingPageGraphic.containsPoint).toHaveBeenCalled();
      expect(h.pageStore.setCurrentPage).not.toHaveBeenCalled();
    });

    it('should skip click navigation after the user dragged the canvas', async () => {
      const graphic = {
        id: 'g1',
        config: { zIndex: 1, customProps: { targetType: 'page', targetPage: 'p2' } },
        containsPoint: vi.fn(() => true),
      };
      setupStores({ graphics: [graphic] });
      const wrapper = mountPreview();
      await settle();
      const target = wrapper.find('.canvas-wrapper');

      await target.trigger('mousedown', { clientX: 10, clientY: 10 });
      await target.trigger('mousemove', { clientX: 30, clientY: 30 });
      await wrapper.find('canvas.preview-canvas').trigger('click', { clientX: 0, clientY: 0 });

      expect(graphic.containsPoint).not.toHaveBeenCalled();
      expect(h.pageStore.setCurrentPage).not.toHaveBeenCalled();
    });
  });

  describe('context menu and runtime panels', () => {
    it('should open the context menu at the pointer position and close it again', async () => {
      setupStores();
      const wrapper = mountPreview();
      await settle();

      expect(wrapper.findComponent(ContextMenuUIStub).props('visible')).toBe(false);
      await wrapper.find('.canvas-wrapper').trigger('contextmenu', { clientX: 120, clientY: 80 });

      expect(wrapper.findComponent(ContextMenuUIStub).props('visible')).toBe(true);
      expect(wrapper.findComponent(ContextMenuUIStub).props('x')).toBe(120);
      expect(wrapper.findComponent(ContextMenuUIStub).props('y')).toBe(80);
      const ids = menuItems(wrapper).map((item) => item.id);
      expect(ids).toEqual(expect.arrayContaining(['refresh', 'data-panel', 'fullscreen', 'theme-toggle', 'performance', 'statistics', 'script-monitor', 'debug-panel', 'carousel-settings', 'fitmode-contain']));

      wrapper.findComponent(ContextMenuUIStub).vm.$emit('close');
      await nextTick();
      expect(wrapper.findComponent(ContextMenuUIStub).props('visible')).toBe(false);
    });

    it('should prefix the active fit mode with a checkmark in the context menu', async () => {
      setupStores({ fitMode: 'contain' });
      const wrapper = mountPreview();
      await settle();

      const items = menuItems(wrapper);
      expect(items.find((item) => item.id === 'fitmode-contain')?.label).toBe('✓ zoomManager.fitModes.contain.label');
      expect(items.find((item) => item.id === 'fitmode-stretch')?.label).toBe('zoomManager.fitModes.stretch.label');
    });

    it('should ignore clicks on the fit-mode group header', async () => {
      setupStores({ fitMode: 'contain' });
      const wrapper = mountPreview();
      await settle();

      await clickMenuItem(wrapper, 'fitmode-header');

      expect(wrapper.findComponent(DebugPanelStub).props('fitMode')).toBe('contain');
    });

    it('should toggle the theme, performance, statistics, debug and script monitor panels from the menu', async () => {
      setupStores({ fitMode: 'contain' });
      const wrapper = mountPreview();
      await settle();

      await clickMenuItem(wrapper, 'theme-toggle');
      expect(wrapper.findComponent(ThemeSelectorPanelStub).props('visible')).toBe(true);
      wrapper.findComponent(ThemeSelectorPanelStub).vm.$emit('close');
      await nextTick();
      expect(wrapper.findComponent(ThemeSelectorPanelStub).props('visible')).toBe(false);

      await clickMenuItem(wrapper, 'performance');
      expect(wrapper.findComponent(PerformancePanelStub).props('visible')).toBe(true);
      await clickMenuItem(wrapper, 'performance');
      expect(wrapper.findComponent(PerformancePanelStub).props('visible')).toBe(false);

      await clickMenuItem(wrapper, 'statistics');
      expect(wrapper.findComponent(StatisticsPanelStub).props('visible')).toBe(true);
      await clickMenuItem(wrapper, 'statistics');
      expect(wrapper.findComponent(StatisticsPanelStub).props('visible')).toBe(false);

      await clickMenuItem(wrapper, 'script-monitor');
      expect(wrapper.findComponent(ScriptMonitorDialogStub).props('visible')).toBe(true);

      await clickMenuItem(wrapper, 'debug-panel');
      const debug = wrapper.findComponent(DebugPanelStub);
      expect(debug.props('visible')).toBe(true);
      const diagnostics = debug.props('diagnosticInfo');
      expect(diagnostics).toMatchObject({
        canvasRefExists: true,
        canvasWidth: 800,
        canvasHeight: 600,
        fitMode: 'contain',
        currentPageName: 'Main',
        currentPageId: 'p1',
        graphicsCount: 0,
        backendExists: true,
      });
    });

    it('should apply theme selection, persist it and notify graphics', async () => {
      const onThemeChanged = vi.fn();
      const graphic = { id: 'g1', config: { zIndex: 1 }, onThemeChanged };
      setupStores({ graphics: [graphic] });
      const storageSpy = vi.spyOn(Storage.prototype, 'setItem');
      const wrapper = mountPreview();
      await settle();

      await clickMenuItem(wrapper, 'theme-toggle');
      wrapper.findComponent(ThemeSelectorPanelStub).vm.$emit('select', 'light');
      await nextTick();

      expect(h.theme.setTheme).toHaveBeenCalledWith('light');
      expect(h.invalidateThemeCache).toHaveBeenCalled();
      expect(storageSpy).toHaveBeenCalledWith('runtime-theme', 'light');
      expect(onThemeChanged).toHaveBeenCalledWith('light');
      expect(wrapper.findComponent(ThemeSelectorPanelStub).props('visible')).toBe(false);
      expect(wrapper.findComponent(ThemeSelectorPanelStub).props('currentTheme')).toBe('light');
    });

    it('should render data panel sources from the data source manager and refresh on ws flushes', async () => {
      const page = setupStores();
      h.dataSourceManager = {
        initialized: true,
        getAllSources: vi.fn(() => [{ id: 'ds-1', type: 'tag', status: 'active' }]),
        getStatus: vi.fn(() => ({ sources: [{ id: 'ds-1', name: 'Source 1', status: 'connected', lastFetchTime: 123 }] })),
        getBindings: vi.fn(() => [{ tagId: 'tag-1' }]),
        getVariableMeta: vi.fn(() => ({ dataSourceId: 'ds-1', tagName: 'Temperature', unit: 'C', dataType: 'float' })),
        getCachedValue: vi.fn(() => ({ value: 42, quality: 'good', timestamp: 456 })),
      };
      const wrapper = mountPreview();
      await settle();

      await clickMenuItem(wrapper, 'data-panel');
      const panel = wrapper.findComponent(RuntimeDataPanelStub);
      expect(panel.props('visible')).toBe(true);
      expect(panel.props('wsConnected')).toBe(false);
      const sources = panel.props('sources') as any[];
      expect(sources).toHaveLength(1);
      expect(sources[0]).toMatchObject({
        id: 'ds-1',
        name: 'Source 1',
        type: 'tag',
        status: 'connected',
        lastFetchTime: 123,
        lastValue: '42',
        updatedAt: 456,
        quality: 'good',
      });
      expect(sources[0].tags).toEqual([
        {
          tagId: 'tag-1',
          tagName: 'Temperature',
          currentValue: 42,
          quality: 'good',
          lastUpdate: 456,
          unit: 'C',
          dataType: 'float',
        },
      ]);

      h.wsStore.tagFlushVersion++;
      await settle();
      expect(h.dataSourceManager.getAllSources).toHaveBeenCalledTimes(2);

      panel.vm.$emit('close');
      await nextTick();
      expect(panel.props('visible')).toBe(false);
      expect(page.id).toBe('p1');
    });

    it('should render data panel sources from the page data source group when the manager is not initialized', async () => {
      setupStores({
        dataSource: {
          dataSources: [{ id: 'ds-2', name: 'Static Source', type: 'static', enabled: true }],
          variables: [],
        },
      });
      h.extractTagIds.mockReturnValue(['tag-9']);
      h.readTagSnapshot.mockReturnValue({ tagId: 'tag-9', currentValue: 7, quality: 'good' });
      h.buildSourceSummary.mockReturnValue({ lastValue: '7', updatedAt: 1000, quality: 'good' });
      const wrapper = mountPreview();
      await settle();

      await clickMenuItem(wrapper, 'data-panel');
      const panel = wrapper.findComponent(RuntimeDataPanelStub);
      const sources = panel.props('sources') as any[];
      expect(sources).toHaveLength(1);
      expect(sources[0]).toMatchObject({
        id: 'ds-2',
        name: 'Static Source',
        type: 'static',
        status: 'active',
        lastValue: '7',
        updatedAt: 1000,
        quality: 'good',
        wsConnected: false,
      });
      expect(Array.isArray(sources[0].tags)).toBe(true);
      expect(sources[0].tags).toHaveLength(1);
      expect(h.readTagSnapshot).toHaveBeenCalledWith('tag-9', 'tag-9', h.wsStore);
    });

    it('should reload the page from the backend API when the refresh menu item is used', async () => {
      window.history.replaceState({}, '', '/?projectId=proj-1&pageName=Main');
      const page = setupStores();
      const fromJSON = vi.fn();
      (page as any).fromJSON = fromJSON;
      h.pageApi.readPage.mockResolvedValue({ data: { success: true, data: { width: 1200, height: 800 } } });
      const wrapper = mountPreview();
      await settle();

      await clickMenuItem(wrapper, 'refresh');

      expect(h.pageApi.readPage).toHaveBeenCalledWith('proj-1', 'Main');
      expect(fromJSON).toHaveBeenCalledWith({ width: 1200, height: 800 });
      expect(backend().clear).toHaveBeenCalled();
    });

    it('should fall back to the save service when refreshing without a backend URL', async () => {
      const page = setupStores();
      const fromJSON = vi.fn();
      (page as any).fromJSON = fromJSON;
      h.saveServiceManager.isInitialized = () => true;
      h.saveServiceManager.load.mockResolvedValue({ pages: [{ id: 'p1', width: 500 }] });
      const wrapper = mountPreview();
      await settle();

      await clickMenuItem(wrapper, 'refresh');

      expect(h.pageApi.readPage).not.toHaveBeenCalled();
      expect(h.saveServiceManager.load).toHaveBeenCalled();
      expect(fromJSON).toHaveBeenCalledWith({ id: 'p1', width: 500 });
    });
  });

  describe('carousel integration', () => {
    it('should initialize the carousel manager with page entries and show controls for multiple pages', async () => {
      setupStores();
      const wrapper = mountPreview({
        carouselConfig: { enabled: true, autoStart: false, interval: 4000, transition: 'none', showSinglePage: false },
      });
      await settle();

      expect(h.carouselInstances).toHaveLength(1);
      const manager = h.carouselInstances[0];
      expect(manager.buildCarouselPages).toHaveBeenCalledWith([
        { id: 'p1', name: 'Main', index: 0 },
        { id: 'p2', name: 'Second', index: 1 },
      ]);
      expect(manager.start).not.toHaveBeenCalled();
      expect(wrapper.findComponent(CarouselControlsStub).props('visible')).toBe(true);
      expect(wrapper.findComponent(CarouselIndicatorStub).props('visible')).toBe(true);
      expect(wrapper.findComponent(CarouselControlsStub).props('state').carouselPages).toHaveLength(2);
    });

    it('should hide carousel controls for a single page unless showSinglePage is enabled', async () => {
      setupStores({}, {
        pages: [{ id: 'p1', name: 'Main' }],
      });
      const wrapper = mountPreview({
        carouselConfig: { enabled: true, autoStart: false, interval: 4000, transition: 'none', showSinglePage: false },
      });
      await settle();
      expect(wrapper.findComponent(CarouselControlsStub).props('visible')).toBe(false);
      expect(wrapper.findComponent(CarouselIndicatorStub).props('visible')).toBe(false);

      await wrapper.setProps({
        carouselConfig: { enabled: true, autoStart: false, interval: 4000, transition: 'none', showSinglePage: true },
      });
      await nextTick();
      expect(wrapper.findComponent(CarouselControlsStub).props('visible')).toBe(true);
    });

    it('should auto-start the carousel for multiple pages when configured', async () => {
      setupStores();
      mountPreview({
        carouselConfig: { enabled: true, autoStart: true, interval: 4000, transition: 'none', showSinglePage: false },
      });
      await settle();
      expect(h.carouselInstances).toHaveLength(1);
      expect(h.carouselInstances[0].start).toHaveBeenCalled();
    });

    it('should emit carouselConfigChanged and update the manager when settings are saved', async () => {
      setupStores();
      const wrapper = mountPreview();
      await settle();

      const newConfig = { enabled: true, autoStart: true, interval: 6000, transition: 'fade', showSinglePage: true };
      wrapper.findComponent(CarouselSettingsPanelStub).vm.$emit('save', newConfig);
      await nextTick();

      expect(h.carouselInstances[0].updateConfig).toHaveBeenCalledWith(newConfig);
      expect(wrapper.emitted('carouselConfigChanged')).toEqual([[newConfig]]);
      expect(wrapper.findComponent(CarouselSettingsPanelStub).props('config')).toMatchObject(newConfig);
    });

    it('should merge external carousel config updates passed through props', async () => {
      setupStores();
      const wrapper = mountPreview({ carouselConfig: null });
      await settle();

      await wrapper.setProps({
        carouselConfig: { enabled: true, autoStart: false, interval: 7000, transition: 'slide', showSinglePage: true },
      });
      await nextTick();

      expect(wrapper.findComponent(CarouselSettingsPanelStub).props('config')).toMatchObject({
        enabled: true,
        interval: 7000,
        transition: 'slide',
        showSinglePage: true,
      });
    });
  });

  describe('runtime wiring and lifecycle', () => {
    it('should wire the page mode, timers, event bus and script engine on mount', async () => {
      const page = setupStores();
      mountPreview();
      await settle();

      expect(h.pageStore.setPageMode).toHaveBeenCalledWith('preview');
      expect(page.startTimers).toHaveBeenCalled();
      expect(h.eventBusHandlers.has('tagValueChanged')).toBe(true);
      expect(h.scriptHandlers).toHaveLength(1);
    });

    it('should apply script-driven graphic property changes through the canvas backend', async () => {
      setupStores();
      mountPreview();
      await settle();

      const graphic = {
        getPosition: vi.fn(() => ({ x: 1, y: 2 })),
        setPosition: vi.fn(),
        setVisible: vi.fn(),
        setRotation: vi.fn(),
        setPluginProps: vi.fn(),
      };
      backend().getGraphic.mockReturnValue(graphic);

      h.scriptHandlers[0]('g1', {
        x: 10,
        visible: false,
        rotation: 45,
        text: 'hello',
      });

      expect(graphic.setPosition).toHaveBeenCalledWith(10, 2);
      expect(graphic.setVisible).toHaveBeenCalledWith(false);
      expect(graphic.setRotation).toHaveBeenCalledWith(45);
      expect(graphic.setPluginProps).toHaveBeenCalledWith({ text: 'hello' });
      expect(backend().update).toHaveBeenCalledWith(graphic);
    });

    it('should ignore script-driven updates for unknown graphics', async () => {
      setupStores();
      mountPreview();
      await settle();

      backend().getGraphic.mockReturnValue(null);
      h.scriptHandlers[0]('missing', { x: 1 });

      expect(backend().update).not.toHaveBeenCalled();
    });

    it('should observe the container with ResizeObserver when autoSize is enabled', async () => {
      setupStores();
      const wrapper = mountPreview({ autoSize: true });
      await settle();
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(h.observers.length).toBeGreaterThanOrEqual(1);
      expect(h.observers[0].observe).toHaveBeenCalled();

      wrapper.unmount();
      wrappers = wrappers.filter((w) => w !== wrapper);
      expect(h.observers[0].disconnect).toHaveBeenCalled();
    });

    it('should clean up timers, listeners, animation engine and backend on unmount', async () => {
      const page = setupStores();
      const wrapper = mountPreview();
      await settle();
      const unsubscribe = h.eventBusUnsubscribers.get('tagValueChanged');
      expect(unsubscribe).toBeDefined();

      wrapper.unmount();
      wrappers = wrappers.filter((w) => w !== wrapper);

      expect(h.pageStore.setPageMode).toHaveBeenLastCalledWith('edit');
      expect(page.stopTimers).toHaveBeenCalled();
      expect(backend().destroy).toHaveBeenCalled();
      expect(unsubscribe).toHaveBeenCalled();
    });
  });
});
