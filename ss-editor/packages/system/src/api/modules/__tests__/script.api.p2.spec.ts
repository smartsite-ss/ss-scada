// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AxiosInstance } from 'axios';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPatch = vi.fn();
const mockDelete = vi.fn();

const mockClient = {
  get: mockGet,
  post: mockPost,
  patch: mockPatch,
  delete: mockDelete,
} as unknown as AxiosInstance;

vi.mock('../../client', () => ({ default: mockClient }));

async function importScriptApi() {
  const mod = await import('../script.api');
  return mod.scriptApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('scriptApi P2 script list, execution and template branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('script CRUD and execution', () => {
    it('loads scripts and passes trigger type, timeout and sandbox flags on create', async () => {
      const api = await importScriptApi();
      mockGet.mockResolvedValueOnce(ok([]));
      mockPost.mockResolvedValueOnce(ok({ id: 's1' }));

      await api.list('p1');
      expect(mockGet).toHaveBeenCalledWith('/projects/p1/scripts');

      const dto = {
        name: 'poll',
        code: 'return 1;',
        triggerType: 'cron',
        triggerConfig: { cron: '0 * * * *' },
        timeoutMs: 3000,
        allowNetwork: false,
        allowFileSystem: false,
      };
      await api.create('p1', dto);
      expect(mockPost).toHaveBeenCalledWith('/projects/p1/scripts', dto);
    });

    it('updates script status and deletes via dedicated paths', async () => {
      const api = await importScriptApi();
      mockPatch.mockResolvedValueOnce(ok({ id: 's1', status: 'disabled' }));
      mockDelete.mockResolvedValueOnce({ data: ok(null) });

      await api.update('p1', 's1', { status: 'disabled' });
      expect(mockPatch).toHaveBeenCalledWith('/projects/p1/scripts/s1', { status: 'disabled' });

      await api.delete('p1', 's1');
      expect(mockDelete).toHaveBeenCalledWith('/projects/p1/scripts/s1');
    });

    it('executes a script and returns execution history including failures', async () => {
      const api = await importScriptApi();
      mockPost.mockResolvedValueOnce(ok({ success: false, error: 'Timeout' }));
      mockGet.mockResolvedValueOnce(ok([{ id: 'e1', status: 'failed' }]));

      expect((await api.execute('p1', 's1')).data).toEqual({ success: false, error: 'Timeout' });
      expect(mockPost).toHaveBeenCalledWith('/projects/p1/scripts/s1/execute');

      expect((await api.getHistory('p1', 's1')).data[0].status).toBe('failed');
      expect(mockGet).toHaveBeenCalledWith('/projects/p1/scripts/s1/history');
    });

    it('propagates execution errors and fetches API function catalog', async () => {
      const api = await importScriptApi();
      mockPost.mockRejectedValueOnce(new Error('Script syntax error'));
      await expect(api.execute('p1', 's1')).rejects.toThrow('Script syntax error');

      mockGet.mockResolvedValueOnce(ok([{ name: 'readTag', description: 'Read a tag' }]));
      expect((await api.getApiFunctions()).data[0].name).toBe('readTag');
      expect(mockGet).toHaveBeenCalledWith('/api/functions');
    });
  });

  describe('script template filter and instantiation', () => {
    it('forwards category and keyword filters to getScriptTemplates', async () => {
      const api = await importScriptApi();
      mockGet.mockResolvedValueOnce(ok([{ id: 'tpl-1', category: 'data_transform' }]));

      const result = await api.getScriptTemplates('p1', { category: 'data_transform', keyword: 'scale' });

      expect(mockGet).toHaveBeenCalledWith('/projects/p1/scripts/templates', {
        params: { category: 'data_transform', keyword: 'scale' },
      });
      expect(result).toHaveLength(1);
    });

    it('unwraps bare arrays and handles empty template responses', async () => {
      const api = await importScriptApi();
      mockGet.mockResolvedValueOnce({ data: [{ id: 'tpl-2' }] });
      expect(await api.getScriptTemplates('p1')).toEqual([{ id: 'tpl-2' }]);

      mockGet.mockResolvedValueOnce({ data: { data: [] } });
      expect(await api.getScriptTemplates('p1')).toEqual([]);
    });

    it('instantiates a template with a custom name and unwraps the created script', async () => {
      const api = await importScriptApi();
      mockPost.mockResolvedValueOnce(ok({ id: 's9', name: 'MyCopy' }));

      const result = await api.instantiateTemplate('p1', 'tpl-1', 'MyCopy');

      expect(mockPost).toHaveBeenCalledWith('/projects/p1/scripts/templates/tpl-1/instantiate', {
        name: 'MyCopy',
      });
      expect(result.id).toBe('s9');
    });

    it('returns undefined from deleteScriptTemplate and propagates update errors', async () => {
      const api = await importScriptApi();
      mockDelete.mockResolvedValueOnce({ data: ok(null) });
      await expect(api.deleteScriptTemplate('p1', 'tpl-1')).resolves.toBeUndefined();

      mockPatch.mockRejectedValueOnce(new Error('Builtin template is read-only'));
      await expect(api.updateScriptTemplate('p1', 'tpl-1', { code: 'x' }))
        .rejects.toThrow('Builtin template is read-only');
    });
  });
});
