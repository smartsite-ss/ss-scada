// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { shallowMount } from '@vue/test-utils';
import FetchPanel from '../FetchPanel.vue';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

const { mockPageDataSourceStore } = vi.hoisted(() => ({
  mockPageDataSourceStore: {
    fetchLoading: false,
    fetchError: '',
    currentFetchResult: null as any,
  },
}));

vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t: (key: string) => key }),
  i18n: { global: { t: (key: string) => key } },
}));

vi.mock('../../../../../../../system/src/stores/pageDataSource.store', () => ({
  usePageDataSourceStore: () => mockPageDataSourceStore,
}));

vi.mock('../sourceMeta', () => ({
  getQualityColor: (quality: string) => (quality === 'good' ? '#18a058' : '#d03050'),
}));

let realDoc: Document;
let realWin: any;

function mountPanel() {
  return shallowMount(FetchPanel, {
    global: { mocks: { $t: (key: string) => key } },
  });
}

function setResult(result: any) {
  mockPageDataSourceStore.currentFetchResult = result;
}

describe('FetchPanel', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
    mockPageDataSourceStore.fetchLoading = false;
    mockPageDataSourceStore.fetchError = '';
    mockPageDataSourceStore.currentFetchResult = null;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the fetch button and empty hint, and emits fetch on click', async () => {
    const wrapper = mountPanel();
    expect(wrapper.find('.btn-primary').text()).toContain('dataPanel.fetchAll');
    expect(wrapper.find('.fetch-empty').text()).toContain('dataPanel.fetchHint');

    await wrapper.find('.btn-primary').trigger('click');
    expect(wrapper.emitted('fetch')).toHaveLength(1);
  });

  it('disables fetching and shows a spinner while loading', () => {
    mockPageDataSourceStore.fetchLoading = true;
    const wrapper = mountPanel();
    expect(wrapper.find('.btn-primary').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.btn-spinner').exists()).toBe(true);
    expect(wrapper.find('.fetch-loading').exists()).toBe(true);
    expect(wrapper.find('.fetch-empty').exists()).toBe(false);
  });

  it('shows the fetch error when the store reports one', () => {
    mockPageDataSourceStore.fetchError = 'Network unavailable';
    const wrapper = mountPanel();
    expect(wrapper.find('.fetch-error').text()).toBe('Network unavailable');
    expect(wrapper.find('.fetch-empty').exists()).toBe(false);
  });

  it('renders one result row per fetched item with formatted values', () => {
    setResult({
      sourceName: 'PlcSource',
      sourceType: 'tag',
      timestamp: 0,
      items: [
        { tagId: 'temp', value: 23.5, quality: 'good', time: '10:00:00' },
        { tagId: 'running', value: true, quality: 'bad', time: '10:00:01' },
        { tagId: 'payload', value: { a: 1 }, quality: 'good', time: '10:00:02' },
        { tagId: 'none', value: null, quality: 'good', time: '10:00:03' },
      ],
    });
    const wrapper = mountPanel();
    const rows = wrapper.findAll('.result-item');
    expect(rows).toHaveLength(4);
    expect(rows[0].find('.result-value').text()).toBe('23.5');
    expect(rows[1].find('.result-value').text()).toBe('true');
    expect(rows[2].find('.result-value').text()).toBe('{"a":1}');
    expect(rows[3].find('.result-value').text()).toBe('null');
    expect(rows[0].find('.result-quality').text()).toBe('good');
    expect(rows[0].find('.quality-dot').attributes('style')).toContain('rgb(24, 160, 88)');
  });

  it('labels the source with its translated type', () => {
    setResult({
      sourceName: 'PlcSource',
      sourceType: 'tag',
      timestamp: 0,
      items: [{ tagId: 'temp', value: 1, quality: 'good', time: '10:00:00' }],
    });
    const wrapper = mountPanel();
    expect(wrapper.find('.results-source').text()).toBe('— PlcSource (dataPanel.sourceTypeTag)');
  });

  it('falls back to the raw source type for an unknown type label', () => {
    setResult({
      sourceName: 'Custom',
      sourceType: 'mqtt',
      timestamp: 0,
      items: [{ tagId: 't', value: 1, quality: 'good', time: '10:00:00' }],
    });
    expect(mountPanel().find('.results-source').text()).toBe('— Custom (mqtt)');
  });

  it('shows the last fetch time when a timestamp is present', () => {
    setResult({
      sourceName: 'PlcSource',
      sourceType: 'api',
      timestamp: Date.parse('2025-01-01T10:00:00Z'),
      items: [{ tagId: 'temp', value: 1, quality: 'good', time: '10:00:00' }],
    });
    const wrapper = mountPanel();
    expect(wrapper.find('.fetch-time').exists()).toBe(true);
    expect(wrapper.find('.fetch-time').text()).toContain(new Date(Date.parse('2025-01-01T10:00:00Z')).toLocaleTimeString());
  });

  it('toggles the raw JSON section when raw data is available', async () => {
    setResult({
      sourceName: 'PlcSource',
      sourceType: 'tag',
      timestamp: 0,
      rawData: { temperature: 23.5 },
      items: [{ tagId: 'temp', value: 23.5, quality: 'good', time: '10:00:00' }],
    });
    const wrapper = mountPanel();
    expect(wrapper.find('.raw-data-content').text()).toContain('"temperature": 23.5');
    expect(wrapper.find('.raw-data-content').attributes('style')).toContain('display: none');

    await wrapper.find('.raw-data-toggle').trigger('click');
    expect(wrapper.find('.raw-data-content').attributes('style')).toBe('');
  });

  it('handles a result with no items as an empty result set', () => {
    setResult({ sourceName: 'PlcSource', sourceType: 'tag', timestamp: 0 });
    const wrapper = mountPanel();
    expect(wrapper.find('.fetch-results').exists()).toBe(false);
    expect(wrapper.find('.fetch-empty').exists()).toBe(true);
  });
});
