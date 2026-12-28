// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ref, nextTick, reactive, type Ref } from 'vue';
import { shallowMount } from '@vue/test-utils';
import PropertyPanel from '../../graphic-editing/property/PropertyPanel.vue';

const h = vi.hoisted(() => ({
  selectionApi: null as any,
  updateGraphic: vi.fn(),
  pageStore: { currentPage: null as any, updatePage: vi.fn() },
  themeStyles: { '--ss-primary-color': '#409EFF' },
}));

vi.mock('../../composables/useSelection', () => ({
  useSelection: () => h.selectionApi,
}));

vi.mock('../../composables/useGraphic', () => ({
  useGraphic: () => ({ updateGraphic: h.updateGraphic }),
}));

vi.mock('@scada-editor/core', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return {
    ...actual,
    registerLocaleMessages: vi.fn(),
    useTheme: () => ({ themeStyles: h.themeStyles }),
    usePageStore: () => h.pageStore,
  };
});

const StyleStub = {
  name: 'StylePanel',
  props: ['graphicProperties'],
  emits: ['update-graphic-properties'],
  template: '<div class="stub-style-panel" />',
};
const DataStub = {
  name: 'DataPanel',
  props: ['graphicProperties'],
  emits: ['update-graphic-properties'],
  template: '<div class="stub-data-panel" />',
};
const InteractionStub = {
  name: 'InteractionPanel',
  props: ['graphicProperties'],
  emits: ['update-graphic-properties'],
  template: '<div class="stub-interaction-panel" />',
};
const CanvasPropertiesStub = {
  name: 'CanvasProperties',
  props: ['pageProperties'],
  emits: ['update-page-properties'],
  template: '<div class="stub-canvas-properties" />',
};
const TimerPanelStub = {
  name: 'TimerPanel',
  props: ['page'],
  emits: ['update-page'],
  template: '<div class="stub-timer-panel" />',
};
const JsonPanelStub = {
  name: 'JsonPanel',
  template: '<div class="stub-json-panel" />',
};

let selectionRef: Ref<any>;

function mountPanel() {
  return shallowMount(PropertyPanel, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        StylePanel: StyleStub,
        DataPanel: DataStub,
        InteractionPanel: InteractionStub,
        CanvasProperties: CanvasPropertiesStub,
        TimerPanel: TimerPanelStub,
        JsonPanel: JsonPanelStub,
      },
    },
  });
}

function createGraphic(overrides: Record<string, any> = {}): any {
  return {
    id: 'g1',
    type: 'rectangle',
    config: {
      id: 'g1',
      type: 'rectangle',
      name: 'Rectangle',
      geometry: { x: 10, y: 20, width: 100, height: 80, rotation: 0, scale: 1 },
      style: { backgroundColor: '#fff' },
      locked: false,
      visible: true,
      updatedAt: 100,
    },
    ...overrides,
  };
}

describe('PropertyPanel P2 component structure', () => {
  beforeEach(() => {
    selectionRef = ref<any>(null);
    h.selectionApi = { selectedGraphic: selectionRef };
    h.updateGraphic.mockClear();
    h.pageStore = reactive({
      updatePage: vi.fn(),
      currentPage: {
        id: 'page-1',
        width: 800,
        height: 600,
        scale: 100,
        backgroundColor: '#ffffff',
        backgroundImage: '',
        updatePageProperties: vi.fn(),
      } as any,
    });
  });

  describe('canvas properties mode', () => {
    it('should show canvas tabs when no graphic is selected', () => {
      const wrapper = mountPanel();

      expect(wrapper.find('h3').text()).toBe('propertyPanel.canvasProperties');
      const tabs = wrapper.findAll('.tab-button');
      expect(tabs.map((tab) => tab.text())).toEqual([
        'propertyPanel.properties',
        'propertyPanel.timers',
        'tabPanel.json',
      ]);
      expect(wrapper.find('.stub-canvas-properties').exists()).toBe(true);
    });

    it('should switch between canvas properties, timers and JSON tabs', async () => {
      const wrapper = mountPanel();
      const tabs = wrapper.findAll('.tab-button');

      await tabs[1].trigger('click');
      expect(wrapper.find('.stub-timer-panel').exists()).toBe(true);
      expect(wrapper.find('.stub-canvas-properties').exists()).toBe(false);

      await tabs[2].trigger('click');
      expect(wrapper.find('.stub-json-panel').exists()).toBe(true);
      expect(wrapper.find('.stub-timer-panel').exists()).toBe(false);

      await tabs[0].trigger('click');
      expect(wrapper.find('.stub-canvas-properties').exists()).toBe(true);
    });

    it('should apply theme styles to the root element', () => {
      const wrapper = mountPanel();
      expect(wrapper.find('.property-panel').attributes('style')).toContain(
        '--ss-primary-color: #409EFF',
      );
    });

    it('should update page properties through the current page method', () => {
      const wrapper = mountPanel();

      wrapper.findComponent(CanvasPropertiesStub).vm.$emit('update-page-properties');

      expect(h.pageStore.currentPage.updatePageProperties).toHaveBeenCalledWith({
        width: 800,
        height: 600,
        backgroundColor: '#ffffff',
        backgroundImage: '',
        scale: 100,
      });
      expect(h.pageStore.updatePage).not.toHaveBeenCalled();
    });

    it('should fall back to the page store when currentPage has no updatePageProperties', () => {
      h.pageStore.currentPage = {
        id: 'page-2',
        width: 1280,
        height: 720,
        scale: 100,
        backgroundColor: '#000000',
        backgroundImage: 'bg.png',
      };
      const wrapper = mountPanel();

      wrapper.findComponent(CanvasPropertiesStub).vm.$emit('update-page-properties');

      expect(h.pageStore.updatePage).toHaveBeenCalledWith('page-2', h.pageStore.currentPage);
    });

    it('should skip page updates when the page has no id', () => {
      h.pageStore.currentPage = null;
      const wrapper = mountPanel();

      wrapper.findComponent(CanvasPropertiesStub).vm.$emit('update-page-properties');

      expect(h.pageStore.updatePage).not.toHaveBeenCalled();
    });

    it('should refresh page properties when the current page changes', async () => {
      const wrapper = mountPanel();
      const nextPage = {
        id: 'page-next',
        width: 1920,
        height: 1080,
        scale: 100,
        backgroundColor: '#eeeeee',
        backgroundImage: '',
        updatePageProperties: vi.fn(),
      };

      h.pageStore.currentPage = nextPage;
      await nextTick();

      wrapper.findComponent(CanvasPropertiesStub).vm.$emit('update-page-properties');
      expect(nextPage.updatePageProperties).toHaveBeenCalledWith(
        expect.objectContaining({ width: 1920, height: 1080, backgroundColor: '#eeeeee' }),
      );
    });
  });

  describe('graphic properties mode', () => {
    it('should show graphic tabs and the style panel by default when a graphic is selected', () => {
      selectionRef.value = createGraphic();
      const wrapper = mountPanel();

      expect(wrapper.find('h3').text()).toBe('propertyPanel.componentProperties');
      const tabs = wrapper.findAll('.tab-button');
      expect(tabs.map((tab) => tab.text())).toEqual([
        'propertyPanel.style',
        'propertyPanel.data',
        'propertyPanel.interaction',
      ]);
      expect(tabs[0].classes()).toContain('active');
      expect(wrapper.find('.stub-style-panel').exists()).toBe(true);
    });

    it('should switch between style, data and interaction panels', async () => {
      selectionRef.value = createGraphic();
      const wrapper = mountPanel();
      const tabs = wrapper.findAll('.tab-button');

      await tabs[1].trigger('click');
      expect(wrapper.find('.stub-data-panel').exists()).toBe(true);
      expect(wrapper.find('.stub-style-panel').exists()).toBe(false);
      expect(tabs[1].classes()).toContain('active');

      await tabs[2].trigger('click');
      expect(wrapper.find('.stub-interaction-panel').exists()).toBe(true);
      expect(wrapper.find('.stub-data-panel').exists()).toBe(false);

      await tabs[0].trigger('click');
      expect(wrapper.find('.stub-style-panel').exists()).toBe(true);
    });

    it('should normalize missing animation and data source sections', () => {
      selectionRef.value = createGraphic();
      const wrapper = mountPanel();
      const props = wrapper.findComponent(StyleStub).props('graphicProperties');

      expect(props.animation).toEqual({
        enabled: false,
        type: 'fade-in',
        duration: 0.5,
        delay: 0,
        properties: {},
      });
      expect(props.dataSource).toMatchObject({
        enabled: false,
        dataSource: '',
        dataField: '',
        displayField: '',
        dataMapping: [],
        validation: {
          required: false,
          min: null,
          max: null,
          pattern: '',
          script: '',
          message: '',
        },
      });
      expect(props.events).toEqual([]);
      expect(props.config.id).toBe('g1');
      expect(props.config.type).toBe('rectangle');
    });

    it('should normalize legacy event handler records into an event array', () => {
      const evtA = { id: 'evt-a', type: 'click' };
      const evtB = { id: 'evt-b', type: 'dblclick' };
      selectionRef.value = createGraphic({
        events: { eventHandlers: { 'evt-a': evtA, 'evt-b': evtB } },
      });
      const wrapper = mountPanel();
      const props = wrapper.findComponent(StyleStub).props('graphicProperties');

      expect(props.events).toEqual([evtA, evtB]);
    });

    it('should keep array events, animation, and data source overrides from the graphic', () => {
      const graphic = createGraphic({
        animation: { enabled: true, type: 'slide-right-in', duration: 1, delay: 0.2, properties: {} },
        dataSource: {
          type: 'tag',
          enabled: true,
          dataSource: 'tag-1',
          dataField: 'value',
          displayField: 'label',
          dataMapping: [{ from: 'a', to: 'b' }],
          validation: { required: true, min: 0, max: 10, pattern: '\\d+', script: 'x', message: 'err' },
        },
        events: [{ id: 'evt-1', type: 'click' }],
      });
      selectionRef.value = graphic;
      const wrapper = mountPanel();
      const props = wrapper.findComponent(StyleStub).props('graphicProperties');

      expect(props.animation).toEqual(graphic.animation);
      expect(props.dataSource).toEqual(graphic.dataSource);
      expect(props.events).toEqual(graphic.events);
    });

    it('should forward graphic updates for non-empty event arrays as eventHandlers records', async () => {
      selectionRef.value = createGraphic({
        events: [{ id: 'evt-1', type: 'click' }, { id: 'evt-2', type: 'change' }],
      });
      const wrapper = mountPanel();

      wrapper.findComponent(StyleStub).vm.$emit('update-graphic-properties');

      expect(h.updateGraphic).toHaveBeenCalledTimes(1);
      const [id, payload] = h.updateGraphic.mock.calls[0];
      expect(id).toBe('g1');
      expect(payload.config).toMatchObject({ id: 'g1', type: 'rectangle' });
      expect(payload.events).toEqual({
        eventHandlers: {
          'evt-1': { id: 'evt-1', type: 'click' },
          'evt-2': { id: 'evt-2', type: 'change' },
        },
      });
      expect(payload.dataSource.enabled).toBe(false);
      expect(payload.animation.type).toBe('fade-in');
      expect(typeof payload.config.updatedAt).toBe('number');
    });

    it('should forward an empty events object when the graphic has no events', () => {
      selectionRef.value = createGraphic();
      const wrapper = mountPanel();

      wrapper.findComponent(StyleStub).vm.$emit('update-graphic-properties');

      const payload = h.updateGraphic.mock.calls[0][1];
      expect(payload.events).toEqual({});
    });

    it('should switch back to canvas properties when the selection is cleared', async () => {
      selectionRef.value = createGraphic();
      const wrapper = mountPanel();
      expect(wrapper.find('h3').text()).toBe('propertyPanel.componentProperties');

      selectionRef.value = null;
      await nextTick();

      expect(wrapper.find('h3').text()).toBe('propertyPanel.canvasProperties');
      expect(wrapper.find('.stub-canvas-properties').exists()).toBe(true);
    });

    it('should refresh graphic properties when another graphic is selected', async () => {
      selectionRef.value = createGraphic();
      const wrapper = mountPanel();
      expect(wrapper.findComponent(StyleStub).props('graphicProperties').config.id).toBe('g1');

      selectionRef.value = createGraphic({
        id: 'g2',
        type: 'circle',
        config: {
          id: 'g2',
          type: 'circle',
          name: 'Circle',
          updatedAt: 200,
        },
      });
      await nextTick();

      const props = wrapper.findComponent(StyleStub).props('graphicProperties');
      expect(props.config.id).toBe('g2');
      expect(props.config.type).toBe('circle');
    });
  });
});
