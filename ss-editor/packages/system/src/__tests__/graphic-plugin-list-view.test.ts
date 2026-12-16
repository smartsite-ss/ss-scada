// Copyright (c) 2025 Smart Site Team
// Regression tests for P0-4: graphic plugin management page.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

const { t } = vi.hoisted(() => ({
  t: vi.fn((key: string, _params?: any) => key),
}));

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
}));

const mockGetGraphicTypes = vi.fn(() => [
  { type: 'button', name: 'Button', category: 'basic', version: '1.0.0' },
  { type: 'ammeter', name: 'Ammeter', category: 'electric', version: '0.1.0' },
  { type: 'breaker', name: 'Breaker', category: 'electric', version: '0.1.0' },
]);

vi.mock('@scada-editor/core', () => ({
  GraphicFactory: { getGraphicTypes: (...args: any[]) => mockGetGraphicTypes(...(args as [])) },
  i18n: { global: { t } },
}));

import {
  GRAPHIC_PLUGIN_STATE_KEY,
  isGraphicPluginEnabled,
} from '@scada-editor/shared';

async function mountView() {
  const mod = await import('../views/plugins/GraphicPluginListView.vue');
  return mount(mod.default, {
    global: { mocks: { $t: t } },
  });
}

describe('GraphicPluginListView (P0-4)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    vi.clearAllMocks();
    mockGetGraphicTypes.mockReturnValue([
      { type: 'button', name: 'Button', category: 'basic', version: '1.0.0' },
      { type: 'ammeter', name: 'Ammeter', category: 'electric', version: '0.1.0' },
      { type: 'breaker', name: 'Breaker', category: 'electric', version: '0.1.0' },
    ]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ entries: [] }) }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TC-GPV-001: loads and renders all graphic plugins with enabled state by default', async () => {
    const wrapper = await mountView();
    await flushPromises();

    const cards = wrapper.findAll('.plugin-card');
    expect(cards).toHaveLength(3);
    expect(cards.every((c) => c.find('.status-badge').classes().includes('status-enabled'))).toBe(true);
    expect(wrapper.find('.summary-enabled').text()).toContain('3');
    expect(wrapper.find('.summary-disabled').text()).toContain('0');
  });

  it('TC-GPV-002: toggling a plugin updates UI and shared state', async () => {
    const wrapper = await mountView();
    await flushPromises();

    const buttonCard = wrapper.find('.plugin-card[data-type="button"]');
    await buttonCard.find('.toggle-btn').trigger('click');

    expect(buttonCard.classes()).toContain('disabled');
    expect(buttonCard.find('.status-badge').classes()).toContain('status-disabled');
    expect(isGraphicPluginEnabled('button')).toBe(false);
    expect(JSON.parse(localStorage.getItem(GRAPHIC_PLUGIN_STATE_KEY) || '[]')).toEqual(['button']);
    expect(wrapper.find('.summary-enabled').text()).toContain('2');
    expect(wrapper.find('.summary-disabled').text()).toContain('1');

    await buttonCard.find('.toggle-btn').trigger('click');
    expect(buttonCard.find('.status-badge').classes()).toContain('status-enabled');
    expect(isGraphicPluginEnabled('button')).toBe(true);
  });

  it('TC-GPV-003: reflects disabled state persisted by the editor side', async () => {
    localStorage.setItem(
      GRAPHIC_PLUGIN_STATE_KEY,
      JSON.stringify(['ammeter']),
    );

    const wrapper = await mountView();
    await flushPromises();

    const ammeterCard = wrapper.find('.plugin-card[data-type="ammeter"]');
    expect(ammeterCard.find('.status-badge').classes()).toContain('status-disabled');
    expect(ammeterCard.findAll('button').some((b) => b.classes().includes('sys-btn-primary'))).toBe(true);
  });

  it('TC-GPV-004: search filters plugins by name, type and category', async () => {
    const wrapper = await mountView();
    await flushPromises();

    await wrapper.find('.search-input').setValue('amm');
    expect(wrapper.findAll('.plugin-card')).toHaveLength(1);
    expect(wrapper.find('.plugin-card').attributes('data-type')).toBe('ammeter');

    await wrapper.find('.search-input').setValue('not-found');
    expect(wrapper.findAll('.plugin-card')).toHaveLength(0);
    expect(wrapper.find('.empty-state').exists()).toBe(true);
  });

  it('TC-GPV-005: category filter limits the visible plugins', async () => {
    const wrapper = await mountView();
    await flushPromises();

    await wrapper.find('.category-select').setValue('electric');
    const cards = wrapper.findAll('.plugin-card');
    expect(cards).toHaveLength(2);
    expect(cards.map((c) => c.attributes('data-type'))).toEqual(['ammeter', 'breaker']);
  });

  it('TC-GPV-006: shows merged directory plugin metadata from the registry', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        entries: [
          { type: 'ammeter', category: 'electric', labelEn: 'Ammeter', version: '0.2.0' },
          { type: 'reactor', category: 'electric', labelEn: 'Reactor', version: '0.1.0' },
        ],
      }),
    }));

    const wrapper = await mountView();
    await flushPromises();

    const reactor = wrapper.find('.plugin-card[data-type="reactor"]');
    expect(reactor.exists()).toBe(true);
    expect(reactor.find('.card-title').text()).toBe('Reactor');
    expect(reactor.find('.source-tag').text()).toBe('system.graphicPlugins.sourceDirectory');
    expect(wrapper.find('.plugin-card[data-type="button"] .source-tag').text())
      .toBe('system.graphicPlugins.sourceBuiltin');
  });

  it('TC-GPV-007: refresh button reloads the plugin list', async () => {
    const wrapper = await mountView();
    await flushPromises();
    expect(mockGetGraphicTypes).toHaveBeenCalledTimes(1);

    await wrapper.find('.refresh-btn').trigger('click');
    await flushPromises();
    expect(mockGetGraphicTypes).toHaveBeenCalledTimes(2);
  });
});
