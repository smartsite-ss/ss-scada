// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('graphicPluginState', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('treats all graphic plugins as enabled by default', async () => {
    const state = await import('../graphicPluginState');
    expect(state.isGraphicPluginEnabled('button')).toBe(true);
    expect(state.isGraphicPluginEnabled('ammeter')).toBe(true);
    expect(state.getDisabledGraphicPlugins()).toEqual([]);
  });

  it('persists disabled plugins to localStorage', async () => {
    const state = await import('../graphicPluginState');
    state.setGraphicPluginEnabled('ammeter', false);

    expect(state.isGraphicPluginEnabled('ammeter')).toBe(false);
    expect(state.getDisabledGraphicPlugins()).toEqual(['ammeter']);
    expect(JSON.parse(localStorage.getItem(state.GRAPHIC_PLUGIN_STATE_KEY) || '[]')).toEqual(['ammeter']);
  });

  it('removes a plugin from disabled list when re-enabled', async () => {
    const state = await import('../graphicPluginState');
    state.setGraphicPluginEnabled('ammeter', false);
    state.setGraphicPluginEnabled('button', false);
    state.setGraphicPluginEnabled('ammeter', true);

    expect(state.isGraphicPluginEnabled('ammeter')).toBe(true);
    expect(state.getDisabledGraphicPlugins()).toEqual(['button']);
  });

  it('toggle flips state and returns the new state', async () => {
    const state = await import('../graphicPluginState');
    expect(state.toggleGraphicPlugin('breaker')).toBe(false);
    expect(state.isGraphicPluginEnabled('breaker')).toBe(false);
    expect(state.toggleGraphicPlugin('breaker')).toBe(true);
    expect(state.isGraphicPluginEnabled('breaker')).toBe(true);
  });

  it('loads existing persisted disabled list on init', async () => {
    localStorage.setItem('scada_graphic_plugin_disabled', JSON.stringify(['ammeter']));
    const state = await import('../graphicPluginState');
    expect(state.isGraphicPluginEnabled('ammeter')).toBe(false);
    expect(state.isGraphicPluginEnabled('button')).toBe(true);
  });

  it('falls back to all enabled when stored data is corrupted', async () => {
    localStorage.setItem('scada_graphic_plugin_disabled', '{not-json');
    const state = await import('../graphicPluginState');
    expect(state.isGraphicPluginEnabled('button')).toBe(true);
    expect(state.getDisabledGraphicPlugins()).toEqual([]);
  });

  it('dispatches a state-change event with the updated disabled list', async () => {
    const state = await import('../graphicPluginState');
    const listener = vi.fn();
    window.addEventListener(state.GRAPHIC_PLUGIN_STATE_EVENT, listener as EventListener);
    try {
      state.setGraphicPluginEnabled('ammeter', false);
      expect(listener).toHaveBeenCalledTimes(1);
      const event = listener.mock.calls[0][0] as CustomEvent;
      expect(event.detail).toEqual({
        type: 'ammeter',
        enabled: false,
        disabled: ['ammeter'],
      });
    } finally {
      window.removeEventListener(state.GRAPHIC_PLUGIN_STATE_EVENT, listener as EventListener);
    }
  });
});
