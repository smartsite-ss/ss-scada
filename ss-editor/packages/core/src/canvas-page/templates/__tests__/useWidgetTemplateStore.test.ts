// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useWidgetTemplateStore } from '../useWidgetTemplateStore';
import type { WidgetTemplateMeta } from '../widget-template.types';

/**
 * P1 tests for the Pinia widget-template store.
 * Follows the same Pinia + fetch-spy pattern as the existing template.store tests.
 * Covers CRUD routing, source normalization, save-as defaults and API failures.
 */

const API_BASE = '/api/v1/widget-templates';
const PROJECT_API = '/api/v1/projects/demo-project/widget-templates';

const BUILTIN_META = {
  id: 'builtin-1',
  name: 'Gauge',
  category: 'industrial',
  author: 'system',
  source: 'builtin',
  schemaVersion: 2,
  hasVariables: false,
  variableCount: 0,
} as WidgetTemplateMeta;

const USER_META = {
  id: 'user-1',
  name: 'Motor Panel',
  category: 'custom',
  author: 'user',
  source: 'user',
  schemaVersion: 2,
  hasVariables: true,
  variableCount: 2,
} as WidgetTemplateMeta;

function mockFetchResponse(data: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(JSON.stringify(data)),
    json: () => Promise.resolve(data),
  } as Response);
}

function mockFetchError(message: string) {
  return Promise.resolve({
    ok: false,
    status: 500,
    text: () => Promise.resolve(message),
    json: () => Promise.reject(new Error(message)),
  } as Response);
}

describe('useWidgetTemplateStore', () => {
  let store: ReturnType<typeof useWidgetTemplateStore>;
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    setActivePinia(createPinia());
    store = useWidgetTemplateStore();
    // Reset the module-level project context to prevent leakage between tests
    store.setCurrentProjectId(null);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ==================== initial state / reads ====================

  it('TC-WTS-001: should expose empty lists and default state initially', () => {
    expect(store.builtinTemplates).toEqual([]);
    expect(store.userTemplates).toEqual([]);
    expect(store.isLoading).toBe(false);
    expect(store.selectedCategory).toBe('all');
    expect(store.allTemplates()).toEqual([]);
  });

  it('TC-WTS-002: loadTemplates should split builtin and user templates by source', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse({ success: true, data: [BUILTIN_META, USER_META], source: 'fs' }) as any,
    );

    await store.loadTemplates();

    expect(fetchSpy).toHaveBeenCalledWith(API_BASE, {
      headers: { 'Content-Type': 'application/json' },
    });
    expect(store.builtinTemplates).toEqual([BUILTIN_META]);
    expect(store.userTemplates).toEqual([USER_META]);
    expect(store.isLoading).toBe(false);
  });

  it('TC-WTS-003: loadTemplates should treat a missing data array as empty lists', async () => {
    fetchSpy.mockResolvedValueOnce(mockFetchResponse({ success: true, source: 'fallback' }) as any);

    await store.loadTemplates();

    expect(store.builtinTemplates).toEqual([]);
    expect(store.userTemplates).toEqual([]);
    expect(store.isLoading).toBe(false);
  });

  it('TC-WTS-004: loadTemplates should clear loading state and keep lists on API failure', async () => {
    store.builtinTemplates.push(BUILTIN_META);
    fetchSpy.mockResolvedValueOnce(mockFetchError('Server Error') as any);

    await expect(store.loadTemplates()).resolves.toBeUndefined();

    expect(store.isLoading).toBe(false);
    expect(store.builtinTemplates).toEqual([BUILTIN_META]);
    expect(console.error).toHaveBeenCalled();
  });

  it('TC-WTS-005: setCategory should reload with a query filter, and "all" should omit it', async () => {
    fetchSpy.mockResolvedValue(mockFetchResponse({ success: true, data: [], source: 'fs' }) as any);

    store.setCategory('industrial');
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    expect(store.selectedCategory).toBe('industrial');
    expect(fetchSpy.mock.calls[0][0]).toBe(`${API_BASE}?category=industrial`);

    fetchSpy.mockClear();
    store.setCategory('all');
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    expect(store.selectedCategory).toBe('all');
    expect(fetchSpy.mock.calls[0][0]).toBe(API_BASE);
  });

  it('TC-WTS-006: loadProjectTemplates should append project entries normalized to user source', async () => {
    store.userTemplates.push(USER_META);
    const projectEntries = [
      { ...BUILTIN_META, id: 'project-1', source: 'builtin' },
      { ...BUILTIN_META, id: 'project-2', source: 'market' },
    ];
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse({ success: true, data: projectEntries, source: 'fs' }) as any,
    );

    await store.loadProjectTemplates('demo-project');

    expect(fetchSpy.mock.calls[0][0]).toBe(PROJECT_API);
    expect(store.userTemplates.map((t) => t.id)).toEqual(['user-1', 'project-1', 'project-2']);
    for (const template of store.userTemplates) {
      expect(template.source).toBe('user');
    }
  });

  it('TC-WTS-007: loadProjectTemplates should degrade quietly on failure', async () => {
    fetchSpy.mockResolvedValueOnce(mockFetchError('Not found') as any);

    await store.loadProjectTemplates('demo-project');

    expect(store.userTemplates).toEqual([]);
    expect(console.error).toHaveBeenCalled();
  });

  it('TC-WTS-008: readTemplate should return the template payload from the read endpoint', async () => {
    const template = { ...BUILTIN_META, graphics: [], variables: [] };
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse({ success: true, data: template, source: 'fs' }) as any,
    );

    const result = await store.readTemplate('builtin-1');

    expect(fetchSpy.mock.calls[0][0]).toBe(`${API_BASE}/builtin-1`);
    expect(result).toEqual(template);
  });

  it('TC-WTS-009: readTemplate should return null on failure', async () => {
    fetchSpy.mockResolvedValueOnce(mockFetchError('No such template') as any);

    await expect(store.readTemplate('missing')).resolves.toBeNull();
  });

  // ==================== CRUD ====================

  it('TC-WTS-010: createWidgetTemplate should POST, reload the list and return the new meta', async () => {
    fetchSpy
      .mockResolvedValueOnce(
        mockFetchResponse({ success: true, data: USER_META, message: 'created' }) as any,
      )
      .mockResolvedValueOnce(
        mockFetchResponse({ success: true, data: [BUILTIN_META, USER_META], source: 'fs' }) as any,
      );

    const result = await store.createWidgetTemplate({ name: 'New', graphics: [] }, 'demo-project');

    expect(result).toEqual(USER_META);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy.mock.calls[0][0]).toBe(PROJECT_API);
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ name: 'New', graphics: [] }),
    });
    expect(store.builtinTemplates).toHaveLength(1);
    expect(store.userTemplates).toHaveLength(1);
  });

  it('TC-WTS-011: createWidgetTemplate should return null and skip reload on failure', async () => {
    fetchSpy.mockResolvedValueOnce(mockFetchError('Create failed') as any);

    await expect(store.createWidgetTemplate({ name: 'Bad' })).resolves.toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalled();
  });

  it('TC-WTS-012: updateWidgetTemplate should PUT to the project endpoint and reload', async () => {
    fetchSpy
      .mockResolvedValueOnce(
        mockFetchResponse({ success: true, data: USER_META, message: 'updated' }) as any,
      )
      .mockResolvedValueOnce(
        mockFetchResponse({ success: true, data: [USER_META], source: 'fs' }) as any,
      );

    const result = await store.updateWidgetTemplate('user-1', { name: 'Renamed' }, 'demo-project');

    expect(result).toBe(true);
    expect(fetchSpy.mock.calls[0][0]).toBe(`${PROJECT_API}/user-1`);
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ name: 'Renamed' }),
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('TC-WTS-013: updateWidgetTemplate should return false on failure', async () => {
    fetchSpy.mockResolvedValueOnce(mockFetchError('Update failed') as any);

    await expect(store.updateWidgetTemplate('user-1', {})).resolves.toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('TC-WTS-014: deleteWidgetTemplate should DELETE and reload, or return false on failure', async () => {
    fetchSpy
      .mockResolvedValueOnce(mockFetchResponse({ success: true, message: 'deleted' }) as any)
      .mockResolvedValueOnce(mockFetchResponse({ success: true, data: [], source: 'fs' }) as any);

    await expect(store.deleteWidgetTemplate('user-1', 'demo-project')).resolves.toBe(true);
    expect(fetchSpy.mock.calls[0][0]).toBe(`${PROJECT_API}/user-1`);
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({ method: 'DELETE' });
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    fetchSpy.mockResolvedValueOnce(mockFetchError('Delete failed') as any);
    await expect(store.deleteWidgetTemplate('user-2')).resolves.toBe(false);
    expect(fetchSpy.mock.calls[2][0]).toBe(`${API_BASE}/user-2`);
  });

  // ==================== save-as normalization ====================

  it('TC-WTS-015: saveAsWidgetTemplate should apply defaults and honor the current project context', async () => {
    store.setCurrentProjectId('demo-project');
    fetchSpy
      .mockResolvedValueOnce(
        mockFetchResponse({ success: true, data: USER_META, message: 'created' }) as any,
      )
      .mockResolvedValueOnce(mockFetchResponse({ success: true, data: [], source: 'fs' }) as any);
    const graphics = [{ type: 'rect', props: { text: 'Motor' } }];

    const result = await store.saveAsWidgetTemplate({ name: 'Motor', graphics });

    expect(result).toEqual(USER_META);
    expect(fetchSpy.mock.calls[0][0]).toBe(PROJECT_API);
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toEqual({
      name: 'Motor',
      description: undefined,
      category: 'custom',
      author: 'user',
      source: 'user',
      schemaVersion: 2,
      graphics,
      variables: [],
      thumbnail: undefined,
    });
  });

  it('TC-WTS-016: saveAsWidgetTemplate should use the system endpoint without a project', async () => {
    fetchSpy
      .mockResolvedValueOnce(
        mockFetchResponse({ success: true, data: USER_META, message: 'created' }) as any,
      )
      .mockResolvedValueOnce(mockFetchResponse({ success: true, data: [], source: 'fs' }) as any);
    const variables = [{ key: 'title', label: 'Title', type: 'text' }];

    await store.saveAsWidgetTemplate({
      name: 'Widget',
      description: 'desc',
      category: 'energy',
      graphics: [],
      variables,
      thumbnail: 'data:image/png;base64,xx',
    });

    expect(fetchSpy.mock.calls[0][0]).toBe(API_BASE);
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toEqual({
      name: 'Widget',
      description: 'desc',
      category: 'energy',
      author: 'user',
      source: 'user',
      schemaVersion: 2,
      graphics: [],
      variables,
      thumbnail: 'data:image/png;base64,xx',
    });
  });

  it('TC-WTS-017: allTemplates should combine builtin and user lists in order', () => {
    store.builtinTemplates.push(BUILTIN_META);
    store.userTemplates.push(USER_META);

    expect(store.allTemplates()).toEqual([BUILTIN_META, USER_META]);
  });
});
