// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { reactive, ref } from 'vue';
import { shallowMount } from '@vue/test-utils';
import StylePanel from '../StylePanel.vue';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

const { mockEditor, mockAnimationLabels } = vi.hoisted(() => ({
  mockEditor: {} as any,
  mockAnimationLabels: { fade: 'Fade', 'slide-right-in': 'Slide Right In' },
}));

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

vi.mock('../usePropertyEditor', () => ({
  usePropertyEditor: () => mockEditor,
}));

vi.mock('@scada-editor/core', () => ({
  ALL_ANIMATION_TYPE_LABELS: mockAnimationLabels,
}));

vi.mock('@scada-editor/shared', () => ({
  ColorPicker: { name: 'ColorPicker', template: '<div class="color-picker" />' },
}));

let realDoc: Document;
let realWin: any;

function makeProperties(overrides: Record<string, any> = {}) {
  return reactive({
    config: { id: 'g1', name: 'Rect', type: 'container', locked: false, visible: true, zIndex: 0 },
    geometry: { x: 0, y: 0, width: 100, height: 50, rotation: 0, scale: 1 },
    style: {
      opacity: 0.8,
      backgroundColor: '#ffffff',
      lineHeight: 1.5,
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      shadowSpread: 0,
      shadowColor: '#000000',
    },
    animation: { enabled: false, type: 'fade', duration: 1, delay: 0, properties: {} },
    ...overrides,
  });
}

function mountPanel(properties: any) {
  Object.assign(mockEditor, {
    config: ref(properties.config),
    geometry: ref(properties.geometry),
    style: ref(properties.style),
    hasGeometry: ref(true),
    hasStyleConfig: ref(true),
    showTextStyle: ref(true),
    expandedGroups: ref({
      graphic: true, generic: true, fillBorder: true,
      textStyle: true, shadow: true, animation: true,
    }),
    toggleGroup: vi.fn(),
    onFieldChange: vi.fn(),
    previewAnimation: vi.fn(),
    newPropKey: ref(''),
    newPropValue: ref(''),
    addProp: vi.fn(),
    removeProp: vi.fn(),
    copyGraphicId: vi.fn(),
    styleNum: vi.fn(() => 1),
    setStyleNum: vi.fn(),
  });

  return shallowMount(StylePanel, {
    props: { graphicProperties: properties },
    global: { mocks: { $t: (key: string) => key } },
  });
}

describe('StylePanel', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders all style sections', () => {
    const wrapper = mountPanel(makeProperties());
    const titles = wrapper.findAll('.group-title').map((title) => title.text());
    expect(titles).toContain('stylePanel.graphicProperties');
    expect(titles).toContain('stylePanel.fillAndBorder');
    expect(titles).toContain('stylePanel.textStyle');
    expect(titles).toContain('stylePanel.shadowEffects');
    expect(titles).toContain('stylePanel.enterAnimation');
  });

  it('copies the graphic id from the inline button', async () => {
    const wrapper = mountPanel(makeProperties());
    await wrapper.find('.copy-btn-inline').trigger('click');
    expect(mockEditor.copyGraphicId).toHaveBeenCalledTimes(1);
  });

  it('reports group toggles through the property editor', async () => {
    const wrapper = mountPanel(makeProperties());
    await wrapper.findAll('.group-label')[0].trigger('click');
    expect(mockEditor.toggleGroup).toHaveBeenCalledWith('graphic', expect.anything());
  });

  it('rotates geometry with the quick rotation buttons', async () => {
    const properties = makeProperties();
    const wrapper = mountPanel(properties);
    const buttons = wrapper.findAll('.rotation-row .quick-btn');

    await buttons[0].trigger('click');
    expect(properties.geometry.rotation).toBe(90);
    await buttons[1].trigger('click');
    expect(properties.geometry.rotation).toBe(0);
    expect(mockEditor.onFieldChange).toHaveBeenCalledTimes(2);
  });

  it('resets the scale from the 1:1 button', async () => {
    const properties = makeProperties();
    properties.geometry.scale = 2;
    const wrapper = mountPanel(properties);

    await wrapper.find('.scale-row .quick-btn').trigger('click');
    expect(properties.geometry.scale).toBe(1);
    expect(mockEditor.onFieldChange).toHaveBeenCalled();
  });

  it('converts the opacity slider percentage to a fractional style value', async () => {
    const properties = makeProperties();
    const wrapper = mountPanel(properties);
    await wrapper.find('.opacity-slider').setValue(50);

    expect(properties.style.opacity).toBe(0.5);
    expect(mockEditor.onFieldChange).toHaveBeenCalled();
  });

  it('updates line height from the text style slider', async () => {
    const properties = makeProperties();
    const wrapper = mountPanel(properties);
    await wrapper.findAll('.range-input')[1].setValue(2);

    expect(properties.style.lineHeight).toBe(2);
    expect(mockEditor.onFieldChange).toHaveBeenCalled();
  });

  it('enables animation from the animation group checkbox', async () => {
    const properties = makeProperties();
    const wrapper = mountPanel(properties);
    const animationGroup = wrapper.findAll('.property-group')[5];
    await animationGroup.find('input[type="checkbox"]').setValue(true);

    expect(properties.animation.enabled).toBe(true);
    expect(mockEditor.onFieldChange).toHaveBeenCalled();
  });

  it('previews the animation when its type changes', async () => {
    const properties = makeProperties({
      animation: { enabled: true, type: 'fade', duration: 1, delay: 0, properties: {} },
    });
    const wrapper = mountPanel(properties);
    const animationGroup = wrapper.findAll('.property-group')[5];

    await animationGroup.find('select').setValue('slide-right-in');
    expect(mockEditor.previewAnimation).toHaveBeenCalledTimes(1);
    expect(mockEditor.onFieldChange).toHaveBeenCalled();
  });

  it('renders a shadow preview when a shadow is configured', () => {
    const properties = makeProperties({
      style: {
        opacity: 1,
        shadowBlur: 5,
        shadowOffsetX: 2,
        shadowOffsetY: 3,
        shadowSpread: 1,
        shadowColor: '#ff0000',
        backgroundColor: '#ffffff',
        lineHeight: 1.5,
      },
    });
    const wrapper = mountPanel(properties);
    const preview = wrapper.find('.shadow-preview');
    expect(preview.exists()).toBe(true);
    expect(preview.attributes('style')).toContain('2px 3px 5px 1px');
  });

  it('hides the basic properties group when there is no config', () => {
    const properties = makeProperties({ config: null });
    mockEditor.config = ref(null);
    const wrapper = shallowMount(StylePanel, {
      props: { graphicProperties: properties },
      global: { mocks: { $t: (key: string) => key } },
    });
    const titles = wrapper.findAll('.group-title').map((title) => title.text());
    expect(titles).not.toContain('stylePanel.graphicProperties');
  });
});
