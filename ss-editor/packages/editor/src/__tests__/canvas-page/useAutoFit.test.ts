// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { defineComponent, h, nextTick, reactive, ref, type Ref } from 'vue';
import { mount, type VueWrapper } from '@vue/test-utils';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

const { mockResizeObserver } = vi.hoisted(() => {
  const observers: any[] = [];
  class FakeResizeObserver {
    callback: (entries: any[]) => void;
    observedElement: unknown = null;
    disconnectCalls = 0;
    constructor(callback: (entries: any[]) => void) {
      this.callback = callback;
      observers.push(this);
    }
    observe(element: unknown) {
      this.observedElement = element;
    }
    disconnect() {
      this.disconnectCalls += 1;
    }
  }
  return { mockResizeObserver: { FakeResizeObserver, observers } };
});

const mockPageStore = reactive({ enableAutoFit: false, scaleMin: 20, currentPage: { scale: 100 } });
const mockViewportStore = reactive({ scale: 100, scaleMin: 20 });

vi.mock('@scada-editor/core', async () => {
  // Preserve real core exports when the prebuilt bundle can be loaded; this
  // environment cannot resolve all of its optional dependencies, hence the
  // guarded fallback with the exports the composable actually consumes.
  let actual: any = {};
  try {
    actual = await vi.importActual('@scada-editor/core');
  } catch {
    actual = {};
  }
  return {
    ...actual,
    usePageStore: () => mockPageStore,
    debounce: (fn: (...args: any[]) => void, wait: number) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      return (...args: any[]) => {
        if (timer !== undefined) clearTimeout(timer);
        timer = setTimeout(() => fn(...args), wait);
      };
    },
  };
});

vi.mock('../../stores/useViewportStore', () => ({
  useViewportStore: () => mockViewportStore,
}));

import { useAutoFit } from '../../canvas-page/design-canvas/composables/useAutoFit';

let realDoc: Document;
let realWin: any;
let wrapper: VueWrapper | undefined;
let api: ReturnType<typeof useAutoFit> | undefined;
let containerEl: HTMLElement;
let layerEl: HTMLElement;
let preMountScale: number;
let canvasWidth: Ref<number>;
let canvasHeight: Ref<number>;

function setContainerRect(width: number, height: number) {
  vi.spyOn(containerEl, 'getBoundingClientRect').mockReturnValue({
    width,
    height,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
}

function mountHost() {
  canvasWidth = ref(1920);
  canvasHeight = ref(1080);
  const Host = defineComponent({
    setup() {
      const fit = useAutoFit(canvasWidth, canvasHeight, ref(0), ref(0));
      api = fit;
      preMountScale = fit.calculateAutoFitScale();
      return () =>
        h('div', { ref: fit.containerRef, class: 'fit-container' }, [
          h('div', { class: 'plugin-layer-manager' }),
        ]);
    },
  });

  const host = realDoc.createElement('div');
  realDoc.body.appendChild(host);
  wrapper = mount(Host, { attachTo: host });
  containerEl = wrapper.find('.fit-container').element as HTMLElement;
  layerEl = wrapper.find('.plugin-layer-manager').element as HTMLElement;
}

function unmountHost() {
  wrapper?.unmount();
  wrapper = undefined;
  api = undefined;
}

describe('useAutoFit', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
    vi.stubGlobal('ResizeObserver', mockResizeObserver.FakeResizeObserver);
    vi.useFakeTimers();
    vi.spyOn(console, 'debug').mockImplementation(() => {});

    mockPageStore.enableAutoFit = false;
    mockPageStore.currentPage.scale = 100;
    mockViewportStore.scale = 100;
    mockResizeObserver.observers.length = 0;
  });

  afterEach(() => {
    unmountHost();
    realDoc.body.innerHTML = '';
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps scale unchanged before mount and when auto fit is disabled', () => {
    mountHost();
    setContainerRect(1200, 800);

    expect(preMountScale, 'no container is available during setup').toBe(1);
    expect(api!.calculateAutoFitScale(), 'disabled auto fit falls back to 1').toBe(1);

    api!.applyEditModeAutoFit();
    expect(mockViewportStore.scale, 'applying while disabled resets to 100 percent').toBe(100);
    expect(mockResizeObserver.observers, 'no observer is needed while disabled').toHaveLength(0);
  });

  it('computes a padded fit scale from the container and page dimensions', async () => {
    mockPageStore.enableAutoFit = true;
    mountHost();
    setContainerRect(1200, 800);
    await nextTick();

    // (1200 - 60) / 1920 = 0.59375, 0.59375 * 0.9 = 0.534375
    expect(api!.calculateAutoFitScale()).toBeCloseTo(0.534375, 6);
    expect(mockViewportStore.scale, 'fit scale is stored as a percentage').toBeCloseTo(53.4375, 4);
  });

  it('applies the fit on mount only after the container has a positive size', async () => {
    mockPageStore.enableAutoFit = true;
    mountHost();
    setContainerRect(0, 0);
    await nextTick();

    expect(mockViewportStore.scale, 'zero-sized container must not fit').toBe(100);

    setContainerRect(1000, 600);
    mockResizeObserver.observers[0].callback([{ contentRect: { width: 1000, height: 600 } }]);
    await nextTick();

    expect(mockResizeObserver.observers[0].observedElement, 'the host container is observed').toBe(containerEl);
    expect(mockViewportStore.scale, 'observer retry applies the first valid fit').toBeLessThan(100);
    expect(canvasWidth.value, 'fixture page width is untouched by fitting').toBe(1920);
  });

  it('resets the editor scroll offsets after applying the fit', async () => {
    mockPageStore.enableAutoFit = true;
    mountHost();
    setContainerRect(1200, 800);
    layerEl.scrollLeft = 12;
    layerEl.scrollTop = 34;

    api!.applyEditModeAutoFit();
    await nextTick();

    expect(layerEl.scrollLeft, 'horizontal scroll is reset on the next tick').toBe(0);
    expect(layerEl.scrollTop, 'vertical scroll is reset on the next tick').toBe(0);
  });

  it('reacts to enableAutoFit toggles and canvas dimension changes', async () => {
    mountHost();
    setContainerRect(1200, 800);

    mockPageStore.enableAutoFit = true;
    await nextTick();
    const fittedScale = mockViewportStore.scale;
    expect(fittedScale).toBeLessThan(100);

    mockPageStore.enableAutoFit = false;
    await nextTick();
    expect(mockViewportStore.scale, 'disabling auto fit restores 100 percent').toBe(100);

    mockPageStore.enableAutoFit = true;
    await nextTick();
    expect(mockViewportStore.scale, 're-enabling auto fit applies the fit again').toBeCloseTo(fittedScale, 4);

    canvasWidth.value = 3840;
    await nextTick();
    expect(mockViewportStore.scale, 'a wider page produces a smaller fit scale').toBeLessThan(fittedScale);
  });

  it('debounces window resize events and observer callbacks', async () => {
    mockPageStore.enableAutoFit = true;
    mountHost();
    setContainerRect(1200, 800);
    await nextTick();

    const initialScale = mockViewportStore.scale;
    setContainerRect(1000, 600);
    realWin.dispatchEvent(new realWin.Event('resize'));

    expect(mockViewportStore.scale, 'resize handling is debounced').toBe(initialScale);
    vi.advanceTimersByTime(100);
    await nextTick();
    const afterResize = mockViewportStore.scale;
    expect(afterResize, 'debounced resize recomputes after 100ms').toBeLessThan(initialScale);

    setContainerRect(800, 500);
    mockResizeObserver.observers[0].callback([{ contentRect: { width: 800, height: 500 } }]);
    expect(mockViewportStore.scale, 'observer callback after first fit only schedules work').toBe(afterResize);
    vi.advanceTimersByTime(100);
    await nextTick();
    expect(mockViewportStore.scale, 'observer-triggered debounce recomputes').toBeLessThan(afterResize);
  });

  it('disconnects the observer and stops reacting to resizes after unmount', async () => {
    mockPageStore.enableAutoFit = true;
    mountHost();
    setContainerRect(1200, 800);
    await nextTick();

    const observer = mockResizeObserver.observers[0];
    const scaleBeforeUnmount = mockViewportStore.scale;
    unmountHost();

    expect(observer.disconnectCalls, 'observer is released on unmount').toBe(1);
    setContainerRect(400, 300);
    realWin.dispatchEvent(new realWin.Event('resize'));
    vi.advanceTimersByTime(100);
    await nextTick();
    expect(mockViewportStore.scale, 'unmounted composable no longer changes scale').toBe(scaleBeforeUnmount);
  });
});
