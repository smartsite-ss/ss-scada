// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { shallowMount } from '@vue/test-utils';
import GraphicLibrary from '../GraphicLibrary.vue';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

const { mockGraphics, mockCategoryTree, mockPluginIconMap } = vi.hoisted(() => ({
  mockGraphics: [
    { type: 'button', name: 'Button', category: 'basic', primaryCategory: 'general' },
    { type: 'disabled-graphic', name: 'Disabled', category: 'basic', primaryCategory: 'general' },
    { type: 'gauge', name: 'Gauge', category: 'chart', primaryCategory: 'chart' },
    { type: 'lamp', name: 'Lamp', category: 'decorates_other', primaryCategory: 'decoration' },
  ] as any[],
  mockCategoryTree: [
    { primary: { id: 'general', label: 'General' }, secondaries: [{ id: 'basic', name: 'basic' }, { id: 'form', name: 'form' }] },
    { primary: { id: 'chart', label: 'Charts' }, secondaries: [{ id: 'chart', name: 'chart' }] },
    { primary: { id: 'decoration', label: 'Decoration' }, secondaries: [{ id: 'decorates_other', name: 'decorates_other' }] },
  ] as any[],
  mockPluginIconMap: {} as Record<string, any>,
}));

vi.mock('@scada-editor/plugin-sdk', () => ({
  GraphicFactory: { getGraphicTypes: () => mockGraphics },
  primaryCategories: [],
}));

vi.mock('@scada-editor/core', () => ({
  useTheme: () => ({ themeStyles: {} }),
  i18n: { global: { t: (key: string) => key } },
  GraphicFactory: { getGraphicTypes: () => mockGraphics },
}));

vi.mock('@scada-editor/shared', () => ({
  isGraphicPluginEnabled: (type: string) => type !== 'disabled-graphic',
}));

vi.mock('../../../utils/pluginCategories', () => ({
  getThreeLevelCategoryTree: () => mockCategoryTree,
}));

vi.mock('../../../utils/PluginIconResolver', () => ({
  getPluginIconMap: () => mockPluginIconMap,
}));

vi.mock('../../../shared/directoryIcons', () => ({
  directoryPluginIcons: {},
}));

let realDoc: Document;
let realWin: any;

function mountLibrary() {
  return shallowMount(GraphicLibrary, {
    global: {
      // Let secondary category buttons fall back to the raw category name.
      mocks: {
        $t: (key: string, fallback?: string) =>
          key.startsWith('menu.graphicCategory.') ? '' : (fallback ?? key),
      },
    },
  });
}

async function selectPrimary(wrapper: any, index: number) {
  await wrapper.findAll('.primary-category-btn')[index].trigger('click');
}

describe('GraphicLibrary', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
    Object.keys(mockPluginIconMap).forEach((key) => delete mockPluginIconMap[key]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders all primary categories with the default one active', () => {
    const wrapper = mountLibrary();
    const buttons = wrapper.findAll('.primary-category-btn');
    expect(buttons.map((b) => b.text())).toEqual(['General', 'Charts', 'Decoration']);
    expect(buttons[2].classes()).toContain('active');
  });

  it('starts on the first secondary category of the selected primary', () => {
    const wrapper = mountLibrary();
    const secondaries = wrapper.findAll('.secondary-category-btn');
    expect(secondaries).toHaveLength(1);
    expect(secondaries[0].classes()).toContain('active');
    expect(wrapper.findAll('.component-card')).toHaveLength(1);
    expect(wrapper.find('.component-name').text()).toBe('Lamp');
  });

  it('updates secondary categories when another primary is selected', async () => {
    const wrapper = mountLibrary();
    await selectPrimary(wrapper, 0);

    const secondaries = wrapper.findAll('.secondary-category-btn');
    expect(secondaries.map((b) => b.text())).toEqual(['basic', 'form']);
    expect(secondaries[0].classes()).toContain('active');
    expect(wrapper.findAll('.component-card').map((c) => c.find('.component-name').text())).toEqual(['Button', 'graphicLibrary.naiveButton']);
  });

  it('filters disabled graphics out of the library', async () => {
    const wrapper = mountLibrary();
    await selectPrimary(wrapper, 0);
    const names = wrapper.findAll('.component-name').map((n) => n.text());
    expect(names).not.toContain('Disabled');
  });

  it('shows the empty state when a secondary category has no graphics', async () => {
    const wrapper = mountLibrary();
    await selectPrimary(wrapper, 0);
    await wrapper.findAll('.secondary-category-btn')[1].trigger('click');

    expect(wrapper.findAll('.component-card')).toHaveLength(0);
    expect(wrapper.find('.empty-state').text()).toContain('graphicLibrary.noComponents');
  });

  it('switches the rendered graphics when a secondary category is selected', async () => {
    const wrapper = mountLibrary();
    await selectPrimary(wrapper, 1);
    expect(wrapper.findAll('.component-card').map((c) => c.find('.component-name').text())).toEqual(['Gauge']);
  });

  it('writes the graphic type into the drag payload on dragstart', async () => {
    const wrapper = mountLibrary();
    await selectPrimary(wrapper, 1);
    const dataTransfer = { setData: vi.fn(), effectAllowed: 'none' };

    await wrapper.find('.component-card').trigger('dragstart', { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith('text/plain', 'gauge');
    expect(dataTransfer.effectAllowed).toBe('copy');
  });

  it('uses an image preview when a plugin icon is registered', async () => {
    mockPluginIconMap.gauge = { type: 'image', value: '/icons/gauge.png' };
    const wrapper = mountLibrary();
    await selectPrimary(wrapper, 1);

    const image = wrapper.find('.preview-image');
    expect(image.exists()).toBe(true);
    expect(image.attributes('src')).toBe('/icons/gauge.png');
    expect(image.attributes('alt')).toBe('Gauge');
  });

  it('hides the secondary bar when a primary has no secondary categories', async () => {
    mockCategoryTree.push({ primary: { id: 'empty', label: 'Empty' }, secondaries: [] });
    const wrapper = mountLibrary();
    await selectPrimary(wrapper, 3);

    expect(wrapper.find('.secondary-categories').exists()).toBe(false);
    expect(wrapper.find('.empty-state').exists()).toBe(true);
    mockCategoryTree.pop();
  });
});
