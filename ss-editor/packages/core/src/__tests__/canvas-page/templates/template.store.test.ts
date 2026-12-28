// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

/**
 * canvas-page template.store unit tests
 *
 * Key verification points:
 * 1. setCurrentProjectId correctly sets the project context
 * 2. saveAsTemplate decides the API path based on the project context + saveToSystem
 * 3. After a successful save the template is added to the correct list (systemTemplates / projectTemplates)
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useTemplateStore } from '../../../canvas-page/templates/template.store';
import type { PageTemplate } from '../../../canvas-page/templates/types';

// ─── Test helpers ───

const mockPageConfig: PageTemplate['pageConfig'] = {
  width: 1920,
  height: 1080,
  backgroundColor: '#808080',
  layout: 'free',
};

const mockGraphics = [
  { type: 'rect', x: 100, y: 200, width: 300, height: 150 },
];

const mockTemplateInfo = {
  name: '测试模板',
  description: '单元测试模板',
  category: 'custom' as const,
  pageConfig: mockPageConfig,
  graphics: mockGraphics,
  tags: ['test'],
};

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

// ─── Test suites ───

describe('canvas-page template.store', () => {
  let store: ReturnType<typeof useTemplateStore>;
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    setActivePinia(createPinia());
    store = useTemplateStore();
    // Reset the module-level currentProjectId to prevent leakage between tests
    store.setCurrentProjectId(null);
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ─── Initial state ───

  describe('Initial state', () => {
    it('systemTemplates and projectTemplates are initially empty arrays', () => {
      expect(store.systemTemplates).toEqual([]);
      expect(store.projectTemplates).toEqual([]);
    });

    it('isLoading is initially false', () => {
      expect(store.isLoading).toBe(false);
    });
  });

  // ─── setCurrentProjectId ───

  describe('setCurrentProjectId', () => {
    it('After setting the project ID, saveAsTemplate uses the project-level API', async () => {
      store.setCurrentProjectId('demo-project');

      const savedTemplate = { success: true, data: { ...mockTemplateInfo, id: 'tpl-1', source: 'user' } };
      fetchSpy.mockResolvedValueOnce(mockFetchResponse(savedTemplate) as any);

      await store.saveAsTemplate(mockTemplateInfo);

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url] = fetchSpy.mock.calls[0];
      expect(url).toContain('/api/v1/projects/demo-project/canvas-templates');
    });

    it('After setting null, saveAsTemplate uses the system-level API', async () => {
      store.setCurrentProjectId(null);

      const savedTemplate = { success: true, data: { ...mockTemplateInfo, id: 'tpl-2', source: 'user' } };
      fetchSpy.mockResolvedValueOnce(mockFetchResponse(savedTemplate) as any);

      await store.saveAsTemplate(mockTemplateInfo);

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url] = fetchSpy.mock.calls[0];
      expect(url).toContain('/api/v1/canvas-templates');
      expect(url).not.toContain('/projects/');
    });
  });

  // ─── saveAsTemplate — API path dispatch ───

  describe('saveAsTemplate — API path dispatch', () => {
    it('saveToSystem=false + currentProjectId set → uses the project-level API', async () => {
      store.setCurrentProjectId('my-project');

      const saved = { success: true, data: { ...mockTemplateInfo, id: 'tpl-p1', source: 'user' } };
      fetchSpy.mockResolvedValueOnce(mockFetchResponse(saved) as any);

      await store.saveAsTemplate(mockTemplateInfo, false);

      const [url, options] = fetchSpy.mock.calls[0];
      expect(url).toBe('/api/v1/projects/my-project/canvas-templates');
      expect(options?.method).toBe('POST');
    });

    it('saveToSystem=true → always uses the system-level API, ignoring currentProjectId', async () => {
      store.setCurrentProjectId('my-project');

      const saved = { success: true, data: { ...mockTemplateInfo, id: 'tpl-s1', source: 'user' } };
      fetchSpy.mockResolvedValueOnce(mockFetchResponse(saved) as any);

      await store.saveAsTemplate(mockTemplateInfo, true);

      const [url] = fetchSpy.mock.calls[0];
      expect(url).toBe('/api/v1/canvas-templates');
    });

    it('With currentProjectId unset → falls back to the system-level API even when saveToSystem=false', async () => {
      // Do not call setCurrentProjectId, simulating the scenario where TemplateGallery was never opened

      const saved = { success: true, data: { ...mockTemplateInfo, id: 'tpl-fallback', source: 'user' } };
      fetchSpy.mockResolvedValueOnce(mockFetchResponse(saved) as any);

      await store.saveAsTemplate(mockTemplateInfo, false);

      const [url] = fetchSpy.mock.calls[0];
      expect(url).toBe('/api/v1/canvas-templates');
    });
  });

  // ─── saveAsTemplate — template categorization ───

  describe('saveAsTemplate — template classification', () => {
    it('Project-level save → added to projectTemplates', async () => {
      store.setCurrentProjectId('demo-project');

      const saved = { success: true, data: { ...mockTemplateInfo, id: 'tpl-proj-1', source: 'user' } };
      fetchSpy.mockResolvedValueOnce(mockFetchResponse(saved) as any);

      const result = await store.saveAsTemplate(mockTemplateInfo, false);

      expect(result).not.toBeNull();
      expect(store.projectTemplates).toHaveLength(1);
      expect(store.projectTemplates[0].id).toBe('tpl-proj-1');
      expect(store.systemTemplates).toHaveLength(0);
    });

    it('System-level save → added to systemTemplates', async () => {
      const saved = { success: true, data: { ...mockTemplateInfo, id: 'tpl-sys-1', source: 'user' } };
      fetchSpy.mockResolvedValueOnce(mockFetchResponse(saved) as any);

      const result = await store.saveAsTemplate(mockTemplateInfo, true);

      expect(result).not.toBeNull();
      expect(store.systemTemplates).toHaveLength(1);
      expect(store.systemTemplates[0].id).toBe('tpl-sys-1');
      expect(store.projectTemplates).toHaveLength(0);
    });

    it('Save with currentProjectId=null → added to systemTemplates (fallback behavior)', async () => {
      const saved = { success: true, data: { ...mockTemplateInfo, id: 'tpl-fb-1', source: 'user' } };
      fetchSpy.mockResolvedValueOnce(mockFetchResponse(saved) as any);

      await store.saveAsTemplate(mockTemplateInfo, false);

      expect(store.systemTemplates).toHaveLength(1);
      expect(store.projectTemplates).toHaveLength(0);
    });
  });

  // ─── saveAsTemplate — API failure degradation ───

  describe('saveAsTemplate — API failure degradation', () => {
    it('Should degrade to localStorage (systemTemplates) when the API fails', async () => {
      fetchSpy.mockResolvedValueOnce(mockFetchError('Server Error') as any);

      const result = await store.saveAsTemplate(mockTemplateInfo, true);

      // Still returns the template object when degrading to localStorage
      expect(result).not.toBeNull();
      expect(result!.name).toBe('测试模板');
      // During degradation the template is uniformly added to systemTemplates
      expect(store.systemTemplates).toHaveLength(1);
      expect(store.projectTemplates).toHaveLength(0);
    });

    it('Should degrade even when the API returns success=false', async () => {
      fetchSpy.mockResolvedValueOnce(mockFetchResponse({ success: false, message: 'error' }) as any);

      const result = await store.saveAsTemplate(mockTemplateInfo, false);

      expect(result).not.toBeNull();
      expect(store.systemTemplates).toHaveLength(1);
    });
  });

  // ─── Integration scenario: PageTabs → TemplateSaveDialog full flow ───

  describe('Integration scenario: saving as a template from the context menu', () => {
    it('PageTabs sets projectId first → then saves → correctly uses the project-level API', async () => {
      // Simulate the behavior of PageTabs.openSaveAsTemplateDialog:
      // templateStore.setCurrentProjectId(props.projectId || null);
      store.setCurrentProjectId('real-project');

      // Simulate the user saving in TemplateSaveDialog (saveToSystem=false is the default)
      const saved = { success: true, data: { ...mockTemplateInfo, id: 'tpl-integration-1', source: 'user' } };
      fetchSpy.mockResolvedValueOnce(mockFetchResponse(saved) as any);

      await store.saveAsTemplate(mockTemplateInfo, false);

      const [url] = fetchSpy.mock.calls[0];
      expect(url).toBe('/api/v1/projects/real-project/canvas-templates');
      expect(store.projectTemplates).toHaveLength(1);
    });

    it('Even when projectId is set, saving to system level by user choice works correctly', async () => {
      store.setCurrentProjectId('real-project');

      const saved = { success: true, data: { ...mockTemplateInfo, id: 'tpl-integration-2', source: 'user' } };
      fetchSpy.mockResolvedValueOnce(mockFetchResponse(saved) as any);

      // The user selected "system level" in the TemplateSaveDialog dropdown
      await store.saveAsTemplate(mockTemplateInfo, true);

      const [url] = fetchSpy.mock.calls[0];
      expect(url).toBe('/api/v1/canvas-templates');
      expect(store.systemTemplates).toHaveLength(1);
    });
  });

  // ─── P2 boundary / exception / integration branches ───

  describe('P2 template store boundary and fallback branches', () => {
    beforeEach(() => {
      localStorage.clear();
    });

    it('fetchConfig accepts only reference/copy modes and survives network errors', async () => {
      fetchSpy.mockResolvedValueOnce(mockFetchResponse({ templateMode: 'copy' }) as any);
      await store.fetchConfig();
      expect(store.configMode).toBe('copy');

      fetchSpy.mockResolvedValueOnce(mockFetchResponse({ templateMode: 'unexpected' }) as any);
      await store.fetchConfig();
      expect(store.configMode).toBe('copy');

      fetchSpy.mockRejectedValueOnce(new Error('offline'));
      await expect(store.fetchConfig()).resolves.toBeUndefined();
      expect(store.configMode).toBe('copy');
    });

    it('loadTemplates falls back to built-in and localStorage user templates when the API is unavailable', async () => {
      const localUser = { ...mockTemplateInfo, id: 'local-1', source: 'user' as const };
      const localBuiltin = { ...mockTemplateInfo, id: 'local-builtin', source: 'builtin' as const };
      localStorage.setItem('ss-canvas-page-templates', JSON.stringify([localUser, localBuiltin]));

      fetchSpy.mockRejectedValue(new Error('offline'));
      await store.loadTemplates();

      expect(store.isLoading).toBe(false);
      expect(store.builtinTemplates.length).toBeGreaterThan(0);
      expect(store.systemTemplates.some(t => t.id === 'local-1')).toBe(true);
      expect(store.systemTemplates.some(t => t.id === 'local-builtin')).toBe(false);
      expect(store.projectTemplates).toEqual([]);
    });

    it('loadTemplates loads system and project templates in parallel and applies the config mode', async () => {
      const systemTpl = { ...mockTemplateInfo, id: 'sys-1', source: 'user' as const };
      const projectTpl = { ...mockTemplateInfo, id: 'proj-1', source: 'user' as const };
      fetchSpy.mockImplementation(async (url: any) => {
        if (String(url).endsWith('/config')) {
          return mockFetchResponse({ templateMode: 'copy' }) as any;
        }
        if (String(url).includes('/projects/p-1/')) {
          return mockFetchResponse({ success: true, templates: [projectTpl] }) as any;
        }
        return mockFetchResponse({ success: true, templates: [systemTpl] }) as any;
      });

      await store.loadTemplates('p-1');

      expect(store.isLoading).toBe(false);
      expect(store.configMode).toBe('copy');
      expect(store.systemTemplates.map(t => t.id)).toEqual(['sys-1']);
      expect(store.projectTemplates.map(t => t.id)).toEqual(['proj-1']);
      expect(store.allTemplates.map(t => t.id)).toEqual(['proj-1', 'sys-1']);
    });

    it('filteredTemplates matches category and case-insensitive keyword across name, description and tags', () => {
      store.systemTemplates = [
        { ...mockTemplateInfo, id: 't1', name: 'Alpha Dashboard', category: 'dashboard', description: 'Overview', tags: ['ops'] },
        { ...mockTemplateInfo, id: 't2', name: 'Beta Screen', category: 'custom', description: 'Pressure monitor', tags: ['pump'] },
        { ...mockTemplateInfo, id: 't3', name: 'Gamma', category: 'dashboard', description: '', tags: ['ALPHA-tag'] },
      ];

      store.setCategory('dashboard');
      expect(store.filteredTemplates.map(t => t.id)).toEqual(['t1', 't3']);

      store.setSearchKeyword('pressure');
      expect(store.filteredTemplates.map(t => t.id)).toEqual([]);

      store.setCategory('all');
      expect(store.filteredTemplates.map(t => t.id)).toEqual(['t2']);

      store.setSearchKeyword('alpha');
      expect(store.filteredTemplates.map(t => t.id)).toEqual(['t1', 't3']);

      store.setSearchKeyword('');
      expect(store.filteredTemplates).toHaveLength(3);
    });

    it('findTemplate and isProjectTemplate distinguish project and system templates', () => {
      store.systemTemplates = [{ ...mockTemplateInfo, id: 'sys-1', source: 'user' as const }];
      store.projectTemplates = [{ ...mockTemplateInfo, id: 'proj-1', source: 'user' as const }];

      expect(store.findTemplate('proj-1')?.id).toBe('proj-1');
      expect(store.findTemplate('sys-1')?.id).toBe('sys-1');
      expect(store.findTemplate('missing')).toBeUndefined();
      expect(store.isProjectTemplate('proj-1')).toBe(true);
      expect(store.isProjectTemplate('sys-1')).toBe(false);
      expect(store.hasUserTemplates).toBe(true);
    });

    it('duplicateTemplate returns null for unknown ids and deep-clones graphics at the same level', async () => {
      expect(await store.duplicateTemplate('missing')).toBeNull();

      store.setCurrentProjectId('p-1');
      store.projectTemplates = [{
        ...mockTemplateInfo,
        id: 'proj-1',
        source: 'user' as const,
        graphics: [{ type: 'rect', nested: { value: 1 } }],
      }];
      fetchSpy.mockResolvedValueOnce(mockFetchResponse({ success: true, data: { ...mockTemplateInfo, id: 'dup-1', source: 'user' } }) as any);

      const duplicate = await store.duplicateTemplate('proj-1');
      expect(duplicate?.id).toBe('dup-1');
      expect(fetchSpy.mock.calls[0][0]).toBe('/api/v1/projects/p-1/canvas-templates');
      expect(store.projectTemplates[0].id).toBe('dup-1');
      const body = JSON.parse(fetchSpy.mock.calls[0][1]?.body as string);
      expect(body.name).toBe('测试模板 (副本)');
      expect(body.graphics[0].nested.value).toBe(1);
      expect(body.graphics[0]).not.toBe(store.projectTemplates[0].graphics[0]);
    });

    it('promoteToSystem returns null without a project context or when the API rejects', async () => {
      store.setCurrentProjectId(null);
      expect(await store.promoteToSystem('tpl-1')).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();

      store.setCurrentProjectId('p-1');
      fetchSpy.mockResolvedValueOnce(mockFetchError('Forbidden') as any);
      expect(await store.promoteToSystem('tpl-1')).toBeNull();

      fetchSpy.mockResolvedValueOnce(mockFetchResponse({ success: false }) as any);
      expect(await store.promoteToSystem('tpl-1')).toBeNull();

      const promoted = { ...mockTemplateInfo, id: 'tpl-1', source: 'user' as const };
      fetchSpy.mockResolvedValueOnce(mockFetchResponse({ success: true, data: promoted }) as any);
      expect(await store.promoteToSystem('tpl-1')).toEqual(promoted);
      expect(store.systemTemplates[0].id).toBe('tpl-1');
    });

    it('updateTemplate falls back to local mutation on API failure and returns false for unknown ids', async () => {
      store.systemTemplates = [{ ...mockTemplateInfo, id: 'sys-1', source: 'user' as const }];
      fetchSpy.mockResolvedValueOnce(mockFetchError('Server Error') as any);

      expect(await store.updateTemplate('sys-1', { name: 'Renamed' })).toBe(true);
      expect(store.systemTemplates[0].name).toBe('Renamed');
      expect(JSON.parse(localStorage.getItem('ss-canvas-page-templates') || '[]')[0].name).toBe('Renamed');

      expect(await store.updateTemplate('missing', { name: 'Nope' })).toBe(false);
    });

    it('deleteTemplate removes templates from the correct level on both API success and failure', async () => {
      store.setCurrentProjectId('p-1');
      store.systemTemplates = [{ ...mockTemplateInfo, id: 'sys-1', source: 'user' as const }];
      store.projectTemplates = [{ ...mockTemplateInfo, id: 'proj-1', source: 'user' as const }];

      fetchSpy.mockResolvedValueOnce(mockFetchResponse({}) as any);
      expect(await store.deleteTemplate('proj-1')).toBe(true);
      expect(store.projectTemplates).toEqual([]);
      expect(fetchSpy.mock.calls[0][0]).toBe('/api/v1/projects/p-1/canvas-templates/proj-1');

      fetchSpy.mockResolvedValueOnce(mockFetchError('Server Error') as any);
      expect(await store.deleteTemplate('sys-1')).toBe(true);
      expect(store.systemTemplates).toEqual([]);
      expect(localStorage.getItem('ss-canvas-page-templates')).toBe('[]');
    });

    it('exportTemplate returns null for unknown ids and strips metadata for built-in templates', async () => {
      expect(await store.exportTemplate('missing')).toBeNull();

      store.systemTemplates = [{ ...mockTemplateInfo, id: 'builtin-1', source: 'builtin' as const }];
      const builtinJson = await store.exportTemplate('builtin-1');
      expect(builtinJson).not.toBeNull();
      const parsed = JSON.parse(builtinJson!);
      expect(parsed.name).toBe('测试模板');
      expect(parsed.source).toBe('user');
      expect(parsed.id).toBeUndefined();
      expect(parsed.createdAt).toBeUndefined();
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('exportTemplate prefers the user export endpoint and falls back to local serialization', async () => {
      store.systemTemplates = [{ ...mockTemplateInfo, id: 'user-1', source: 'user' as const }];
      fetchSpy.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: () => Promise.resolve('{"name":"From Server"}'),
      } as any);
      expect(await store.exportTemplate('user-1')).toBe('{"name":"From Server"}');
      expect(fetchSpy.mock.calls[0][0]).toBe('/api/v1/canvas-templates/user-1/export');

      fetchSpy.mockRejectedValueOnce(new Error('offline'));
      const fallback = await store.exportTemplate('user-1');
      expect(JSON.parse(fallback!).name).toBe('测试模板');
    });

    it('importTemplate rejects malformed JSON and required-field gaps, then falls back to local import', async () => {
      expect(await store.importTemplate('{not-json')).toBeNull();
      expect(await store.importTemplate('{}')).toBeNull();
      expect(await store.importTemplate(JSON.stringify({ name: 'No Config', graphics: [] }))).toBeNull();
      expect(await store.importTemplate(JSON.stringify({ name: 'No Graphics', pageConfig: mockPageConfig }))).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();

      fetchSpy.mockRejectedValueOnce(new Error('offline'));
      const payload = JSON.stringify({ name: 'Imported', pageConfig: mockPageConfig, graphics: [] });
      const imported = await store.importTemplate(payload);
      expect(imported?.name).toBe('Imported');
      expect(store.systemTemplates[0].id).toBe(imported?.id);
      expect(localStorage.getItem('ss-canvas-page-templates')).toContain('Imported');
    });

    it('fetchFromApi unwraps both global interceptor and bare success envelopes and rejects bad formats', async () => {
      const tpls = [{ ...mockTemplateInfo, id: 'a', source: 'user' as const }];
      fetchSpy.mockResolvedValueOnce(mockFetchResponse({ code: 0, data: { success: true, templates: tpls } }) as any);
      expect(await store.fetchFromApi('/api/v1/canvas-templates')).toEqual(tpls);

      fetchSpy.mockResolvedValueOnce(mockFetchResponse({ success: true, templates: tpls }) as any);
      expect(await store.fetchFromApi('/api/v1/canvas-templates')).toEqual(tpls);

      fetchSpy.mockResolvedValueOnce(mockFetchResponse({ success: true, templates: 'not-an-array' }) as any);
      await expect(store.fetchFromApi('/api/v1/canvas-templates')).rejects.toThrow();

      fetchSpy.mockResolvedValueOnce(mockFetchError('HTTP 500') as any);
      await expect(store.fetchFromApi('/api/v1/canvas-templates')).rejects.toThrow('HTTP 500');
    });
  });
});
