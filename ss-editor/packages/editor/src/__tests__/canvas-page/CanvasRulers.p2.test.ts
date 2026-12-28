// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { reactive, nextTick } from 'vue';
import { shallowMount } from '@vue/test-utils';
import CanvasRulers from '@/canvas-page/design-canvas/CanvasRulers.vue';

const h = vi.hoisted(() => ({
  pageStore: null as any,
}));

vi.mock('@scada-editor/core', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return {
    ...actual,
    usePageStore: () => h.pageStore,
  };
});

const rulerProps = ['canvasWidth', 'canvasHeight', 'scale', 'scrollLeft', 'scrollTop', 'mousePosition'];

const VerticalRulerStub = {
  name: 'VerticalRuler',
  props: rulerProps,
  emits: ['update:mouse-position'],
  template: '<div class="stub-vertical-ruler" />',
};

const HorizontalRulerStub = {
  name: 'HorizontalRuler',
  props: rulerProps,
  emits: ['update:mouse-position'],
  template: '<div class="stub-horizontal-ruler" />',
};

function mountRulers(props: Record<string, any> = {}) {
  return shallowMount(CanvasRulers, {
    props: {
      canvasWidth: 1600,
      canvasHeight: 900,
      ...props,
    },
    slots: {
      default: '<div class="canvas-slot-content">content</div>',
    },
    global: {
      stubs: {
        VerticalRuler: VerticalRulerStub,
        HorizontalRuler: HorizontalRulerStub,
      },
    },
  });
}

describe('CanvasRulers P2 component behavior', () => {
  beforeEach(() => {
    h.pageStore = reactive({ currentPageScaleFactor: 1 });
  });

  it('should render both rulers, the guide toggle and the default slot by default', () => {
    const wrapper = mountRulers();

    expect(wrapper.findComponent(VerticalRulerStub).exists()).toBe(true);
    expect(wrapper.findComponent(HorizontalRulerStub).exists()).toBe(true);
    expect(wrapper.find('.ruler-intersection').exists()).toBe(true);
    expect(wrapper.find('.guide-line-toggle').exists()).toBe(true);
    expect(wrapper.find('.canvas-slot-content').exists()).toBe(true);
  });

  it('should hide both rulers and the intersection when showRuler is false but keep the slot', () => {
    const wrapper = mountRulers({ showRuler: false });

    expect(wrapper.findComponent(VerticalRulerStub).exists()).toBe(false);
    expect(wrapper.findComponent(HorizontalRulerStub).exists()).toBe(false);
    expect(wrapper.find('.ruler-intersection').exists()).toBe(false);
    expect(wrapper.find('.canvas-slot-content').exists()).toBe(true);
  });

  it('should forward canvas size, scale and scroll offsets to both rulers', () => {
    const wrapper = mountRulers({
      canvasWidth: 1280,
      canvasHeight: 720,
      scrollLeft: 40,
      scrollTop: 25,
      mousePosition: { x: 10, y: 20 },
    });

    for (const stub of [VerticalRulerStub, HorizontalRulerStub]) {
      const ruler = wrapper.findComponent(stub);
      expect(ruler.props('canvasWidth')).toBe(1280);
      expect(ruler.props('canvasHeight')).toBe(720);
      expect(ruler.props('scale')).toBe(1);
      expect(ruler.props('scrollLeft')).toBe(40);
      expect(ruler.props('scrollTop')).toBe(25);
      expect(ruler.props('mousePosition')).toEqual({ x: 10, y: 20 });
    }
  });

  it('should default mouse position to null when not provided', () => {
    const wrapper = mountRulers();
    expect(wrapper.findComponent(VerticalRulerStub).props('mousePosition')).toBeNull();
    expect(wrapper.findComponent(HorizontalRulerStub).props('mousePosition')).toBeNull();
  });

  it('should default scroll offsets to zero when not provided', () => {
    const wrapper = mountRulers();
    expect(wrapper.findComponent(VerticalRulerStub).props('scrollLeft')).toBe(0);
    expect(wrapper.findComponent(VerticalRulerStub).props('scrollTop')).toBe(0);
    expect(wrapper.findComponent(HorizontalRulerStub).props('scrollLeft')).toBe(0);
    expect(wrapper.findComponent(HorizontalRulerStub).props('scrollTop')).toBe(0);
  });

  it('should follow page store scale changes reactively', async () => {
    const wrapper = mountRulers();
    expect(wrapper.findComponent(VerticalRulerStub).props('scale')).toBe(1);

    h.pageStore.currentPageScaleFactor = 1.75;
    await nextTick();

    expect(wrapper.findComponent(VerticalRulerStub).props('scale')).toBe(1.75);
    expect(wrapper.findComponent(HorizontalRulerStub).props('scale')).toBe(1.75);
  });

  it('should start with the guide toggle inactive when reference lines are off', () => {
    const wrapper = mountRulers();
    expect(wrapper.find('.guide-line-toggle').classes()).not.toContain('active');
  });

  it('should reflect an initially enabled reference-line state', () => {
    const wrapper = mountRulers({ showReferenceLines: true });
    expect(wrapper.find('.guide-line-toggle').classes()).toContain('active');
  });

  it('should toggle reference lines and emit every time the guide button is clicked', async () => {
    const wrapper = mountRulers();

    await wrapper.find('.guide-line-toggle').trigger('click');
    expect(wrapper.find('.guide-line-toggle').classes()).toContain('active');
    expect(wrapper.emitted('toggle:reference-lines')).toHaveLength(1);

    await wrapper.find('.guide-line-toggle').trigger('click');
    expect(wrapper.find('.guide-line-toggle').classes()).not.toContain('active');
    expect(wrapper.emitted('toggle:reference-lines')).toHaveLength(2);
  });

  it('should re-emit mouse position updates from either ruler', async () => {
    const wrapper = mountRulers();

    wrapper.findComponent(VerticalRulerStub).vm.$emit('update:mouse-position', { x: 3, y: 4 });
    wrapper.findComponent(HorizontalRulerStub).vm.$emit('update:mouse-position', null);
    await nextTick();

    expect(wrapper.emitted('update:mouse-position')).toEqual([
      [{ x: 3, y: 4 }],
      [null],
    ]);
  });
});
