// Copyright (c) 2025 Smart Site Team
// Regression tests for P0-4: graphic plugin management store.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

const mockGetGraphicTypes = vi.fn(() => [
  { type: 'button', name: 'Button', category: 'basic', version: '1.0.0' },
  { type: 'ammeter', name: 'Ammeter', category: 'electric', version: '0.1.0' },
]);

vi.mock('@scada-editor/core', () => ({
  GraphicFactory: { getGraphicTypes: (...args: any[]) => mockGetGraphicTypes(...(args as [])) },
  i18n: { global: { t: (key: string) => key } },
}));

import {
  useGraphicPluginStore,
  getGraphicPluginRegistryUrl,
} from '../stores/graphicPlugin.store';
import {
  GRAPHIC_PLUGIN_STATE_KEY,
  isGraphicPluginEnabled,
} from '@scada-editor/shared';

const registryResponse = (entries: any[]) => ({
  ok: true,
  json: async () => ({ entries }),
});

describe('useGraphicPluginStore (P0-4)', () => {
  let store: ReturnType<typeof useGraphicPluginStore>;

  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    vi.clearAllMocks();
    mockGetGraphicTypes.mockReturnValue([
      { type: 'button', name: 'Button', category: 'basic', version: '1.0.0' },
      { type: 'ammeter', name: 'Ammeter', category: 'electric', version: '0.1.0' },
    ]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(registryResponse([])));
    store = useGraphicPluginStore();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('TC-GP-001: builds registry url from VITE_PLUGIN_REGISTRY_URL', () => {
    expect(getGraphicPluginRegistryUrl()).toMatch(/\/registry\.json$/);
  });

  it('TC-GP-002: merges GraphicFactory types with directory registry entries', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(registryResponse([
      {
        type: 'ammeter',
        category: 'electric',
        labelEn: 'Ammeter',
        version: '0.2.0',
        icon: '/plugins/electric/ammeter/icon.png',
        url: '/plugins/electric/ammeter/index.mjs',
      },
      {
        type: 'breaker',
        category: 'electric',
        labelEn: 'Breaker',
        version: '0.1.0',
        icon: '/plugins/electric/breaker/icon.png',
        url: '/plugins/electric/breaker/index.mjs',
      },
    ])));

    await store.fetchGraphicPlugins();

    expect(store.error).toBeNull();
    expect(store.plugins.map((p) => p.type)).toEqual(['ammeter', 'breaker', 'button']);

    const ammeter = store.plugins.find((p) => p.type === 'ammeter')!;
    expect(ammeter).toMatchObject({
      name: 'Ammeter',
      source: 'directory',
      version: '0.2.0',
      icon: '/plugins/electric/ammeter/icon.png',
      url: '/plugins/electric/ammeter/index.mjs',
    });

    const breaker = store.plugins.find((p) => p.type === 'breaker')!;
    expect(breaker).toMatchObject({
      name: 'Breaker',
      category: 'electric',
      source: 'directory',
    });

    const button = store.plugins.find((p) => p.type === 'button')!;
    expect(button.source).toBe('builtin');
  });

  it('TC-GP-003: registry fetch failure still returns registered graphics', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));

    await store.fetchGraphicPlugins();

    expect(store.error).toBeNull();
    expect(store.plugins.map((p) => p.type)).toEqual(['ammeter', 'button']);
    expect(store.plugins.every((p) => p.source === 'builtin')).toBe(true);
  });

  it('TC-GP-004: toggling a plugin persists state for the editor side', async () => {
    await store.fetchGraphicPlugins();

    expect(store.isEnabled('button')).toBe(true);
    expect(store.enabledCount).toBe(2);
    expect(store.disabledCount).toBe(0);

    expect(store.toggleEnabled('button')).toBe(false);
    expect(store.isEnabled('button')).toBe(false);
    expect(isGraphicPluginEnabled('button')).toBe(false);
    expect(store.enabledCount).toBe(1);
    expect(store.disabledCount).toBe(1);
    expect(JSON.parse(localStorage.getItem(GRAPHIC_PLUGIN_STATE_KEY) || '[]')).toEqual(['button']);

    expect(store.toggleEnabled('button')).toBe(true);
    expect(store.isEnabled('button')).toBe(true);
    expect(store.disabledCount).toBe(0);
  });

  it('TC-GP-005: setEnabled updates state explicitly', async () => {
    await store.fetchGraphicPlugins();
    store.setEnabled('ammeter', false);
    expect(store.isEnabled('ammeter')).toBe(false);
    store.setEnabled('ammeter', true);
    expect(store.isEnabled('ammeter')).toBe(true);
  });

  it('TC-GP-006: reloads persisted disabled state when fetching', async () => {
    localStorage.setItem(GRAPHIC_PLUGIN_STATE_KEY, JSON.stringify(['ammeter']));
    await store.fetchGraphicPlugins();

    expect(store.isEnabled('ammeter')).toBe(false);
    expect(store.isEnabled('button')).toBe(true);
    expect(store.disabledCount).toBe(1);
  });

  it('TC-GP-007: exposes sorted category list', async () => {
    await store.fetchGraphicPlugins();
    expect(store.categories).toEqual(['basic', 'electric']);
  });

  it('TC-GP-008: surfaces unexpected errors and clears loading flag', async () => {
    mockGetGraphicTypes.mockImplementationOnce(() => {
      throw new Error('registry broken');
    });

    await store.fetchGraphicPlugins();

    expect(store.error).toBe('registry broken');
    expect(store.loading).toBe(false);
    store.clearError();
    expect(store.error).toBeNull();
  });
});
