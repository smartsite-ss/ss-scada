// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { shallowMount } from '@vue/test-utils';
import CanvasProperties from '../CanvasProperties.vue';
import ValueAdjuster from '../../common/ValueAdjuster.vue';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

const { mockConfigStore, mockShowAlert } = vi.hoisted(() => ({
  mockConfigStore: {
    canvas: { renderMode: 'canvas' },
    updateCanvasConfig: vi.fn(),
  },
  mockShowAlert: vi.fn(),
}));

vi.mock('@scada-editor/core', () => ({
  i18n: { global: { t: (key: string) => key } },
  useConfigStore: () => mockConfigStore,
  resolveAssetPath: (path: string) => path,
}));

vi.mock('@scada-editor/shared', () => ({
  ColorPicker: { name: 'ColorPicker', template: '<div class="color-picker" />' },
}));

vi.mock('../../utils/messageBox', () => ({
  showAlert: (...args: any[]) => mockShowAlert(...args),
}));

let realDoc: Document;
let realWin: any;

function makePageProperties(overrides: Record<string, any> = {}) {
  return {
    width: 1920,
    height: 1080,
    backgroundColor: '#ffffff',
    fitMode: 'auto',
    updatePageProperties: vi.fn(),
    ...overrides,
  };
}

function mountPanel(pageProperties: any = makePageProperties()) {
  return shallowMount(CanvasProperties, {
    props: { pageProperties },
    global: { mocks: { $t: (key: string) => key } },
  });
}

describe('CanvasProperties', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
    mockConfigStore.canvas.renderMode = 'canvas';
    mockConfigStore.updateCanvasConfig.mockClear();
    mockShowAlert.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders every canvas settings section', () => {
    const wrapper = mountPanel();
    expect(wrapper.findAll('.property-group')).toHaveLength(5);
    expect(wrapper.text()).toContain('canvasProperties.canvasSize');
    expect(wrapper.text()).toContain('canvasProperties.backgroundSettings');
    expect(wrapper.text()).toContain('canvasProperties.rendererMode');
    expect(wrapper.text()).toContain('canvasProperties.selectionMode');
    expect(wrapper.text()).toContain('canvasProperties.viewportFit');
  });

  it('renders width and height adjusters with configured bounds', () => {
    const wrapper = mountPanel();
    const adjusters = wrapper.findAllComponents(ValueAdjuster);
    expect(adjusters).toHaveLength(2);
    expect(adjusters[0].props('min')).toBe(100);
    expect(adjusters[0].props('step')).toBe(10);
  });

  it('emits updatePageProperties when a size adjuster changes', async () => {
    const wrapper = mountPanel();
    await wrapper.findAllComponents(ValueAdjuster)[0].vm.$emit('update:model-value', 800);
    expect(wrapper.emitted('updatePageProperties')).toHaveLength(1);
  });

  it('offers all renderer options and persists the selected one', async () => {
    const wrapper = mountPanel();
    const select = wrapper.find('.renderer-select');
    expect(select.findAll('option').map((o) => o.attributes('value'))).toEqual(['canvas', 'konva', 'svg', 'webgl']);

    await select.setValue('konva');
    expect(mockConfigStore.updateCanvasConfig).toHaveBeenCalledWith({ renderMode: 'konva' });
    expect(mockShowAlert).toHaveBeenCalledWith(
      'canvasProperties.rendererSwitched',
      'canvasProperties.tip',
      'info',
    );
  });

  it('shows a hint for the current renderer', () => {
    const wrapper = mountPanel();
    expect(wrapper.find('.renderer-hint').text()).toBe('canvasProperties.canvasHint');
  });

  it('persists the selection mode as a canvas config flag', async () => {
    const wrapper = mountPanel();
    const select = wrapper.find('.selection-mode-select');
    expect(select.findAll('option').map((o) => o.attributes('value'))).toEqual(['dom', 'canvas']);

    await select.setValue('canvas');
    expect(mockConfigStore.updateCanvasConfig).toHaveBeenCalledWith({ useCanvasSelection: true });
  });

  it('updates the viewport fit mode when a fit button is clicked', async () => {
    const pageProperties = makePageProperties();
    const wrapper = mountPanel(pageProperties);
    const buttons = wrapper.findAll('.viewport-fit-button');
    expect(buttons).toHaveLength(5);

    await buttons[3].trigger('click');
    expect(pageProperties.updatePageProperties).toHaveBeenCalledWith({ fitMode: 'fitHeight' });
    expect(buttons[3].classes()).toContain('active');
  });

  it('clears background image and color through page property updates', async () => {
    const pageProperties = makePageProperties();
    const wrapper = mountPanel(pageProperties);
    const buttons = wrapper.findAll('.background-control-buttons button');

    await buttons[0].trigger('click');
    await buttons[1].trigger('click');
    expect(pageProperties.updatePageProperties).toHaveBeenCalledWith({ backgroundImage: '' });
    expect(pageProperties.updatePageProperties).toHaveBeenCalledWith({ backgroundColor: '' });
  });

  it('writes a color picked from the ColorPicker into page properties', async () => {
    const pageProperties = makePageProperties();
    const wrapper = mountPanel(pageProperties);
    const picker = wrapper.findComponent({ name: 'ColorPicker' });
    expect(picker.exists()).toBe(true);

    picker.vm.$emit('color-change', '#ff0000');
    expect(pageProperties.backgroundColor).toBe('#ff0000');
  });

  it('falls back to direct property assignment when no updater is available', async () => {
    const pageProperties = { width: 800, height: 600, backgroundColor: '#fff' };
    const mountWithPlainObject = () => shallowMount(CanvasProperties, {
      props: { pageProperties },
      global: { mocks: { $t: (key: string) => key } },
    });
    const wrapper = mountWithPlainObject();
    await wrapper.findAll('.background-control-buttons button')[1].trigger('click');
    expect(pageProperties.backgroundColor).toBe('');
  });
});
