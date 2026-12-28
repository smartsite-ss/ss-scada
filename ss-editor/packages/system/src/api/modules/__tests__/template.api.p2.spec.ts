// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AxiosInstance } from 'axios';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPatch = vi.fn();
const mockPut = vi.fn();
const mockDelete = vi.fn();

const mockClient = {
  get: mockGet,
  post: mockPost,
  patch: mockPatch,
  put: mockPut,
  delete: mockDelete,
} as unknown as AxiosInstance;

vi.mock('../../client', () => ({ default: mockClient }));

async function importTemplateApi() {
  const mod = await import('../template.api');
  return mod.templateApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('templateApi P2 lifecycle, apply/sync, version and category branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('lifecycle and locale handling', () => {
    it('omits locale params when no locale is provided', async () => {
      const api = await importTemplateApi();
      mockGet.mockResolvedValue(ok({ data: [], pagination: {} }));
      mockPatch.mockResolvedValue(ok({ id: 't1' }));
      mockDelete.mockResolvedValue({ data: ok(null) });

      await api.list();
      await api.getById('t1');
      await api.publish('t1');
      await api.deprecate('t1');
      await api.delete('t1');

      expect(mockGet.mock.calls[0][1]).toEqual({ params: undefined });
      expect(mockGet.mock.calls[1][1]).toEqual({ params: undefined });
      expect(mockPatch.mock.calls[0][2]).toEqual({ params: undefined });
      expect(mockPatch.mock.calls[1][2]).toEqual({ params: undefined });
      expect(mockDelete.mock.calls[0][1]).toEqual({ params: undefined });
    });

    it('forwards locale on every localized operation', async () => {
      const api = await importTemplateApi();
      mockGet.mockResolvedValue(ok({}));
      mockPost.mockResolvedValue(ok({}));
      mockPatch.mockResolvedValue(ok({}));
      mockDelete.mockResolvedValue({ data: ok(null) });

      await api.getById('t1', 'en-US');
      await api.create({ name: 't', deviceType: 'plc' }, 'en-US');
      await api.update('t1', { status: 'published' }, 'en-US');
      await api.publish('t1', 'en-US');
      await api.deprecate('t1', 'en-US');
      await api.clone('t1', 'en-US');
      await api.delete('t1', 'en-US');
      await api.getIndex('en-US');
      await api.getLoaded('en-US');
      await api.importTemplate({ name: 't' }, 'en-US');
      await api.rebuildIndex('en-US');

      expect(mockGet.mock.calls[0][1]).toEqual({ params: { locale: 'en-US' } });
      expect(mockPost.mock.calls[0][2]).toEqual({ params: { locale: 'en-US' } });
      expect(mockPatch.mock.calls[0][2]).toEqual({ params: { locale: 'en-US' } });
      expect(mockPatch.mock.calls[1][1]).toBeUndefined();
      expect(mockDelete.mock.calls[0][1]).toEqual({ params: { locale: 'en-US' } });
      expect(mockPost.mock.calls[3][2]).toEqual({ params: { locale: 'en-US' } });
    });

    it('rejects state-transition errors such as publishing an already published template', async () => {
      const api = await importTemplateApi();
      mockPatch.mockRejectedValueOnce(new Error('Template is already published'));
      await expect(api.publish('t1')).rejects.toThrow('Template is already published');
    });

    it('returns linked devices and version metadata for a template', async () => {
      const api = await importTemplateApi();
      mockGet.mockResolvedValueOnce(ok([{ id: 'd1', name: 'pump', status: 'online' }]));
      mockGet.mockResolvedValueOnce(ok({
        id: 't1', version: '2.0.0', status: 'published', linkedDevices: 1,
        variables: [{ name: 'temp', address: '40001', dataType: 'float' }],
      }));

      expect((await api.getLinkedDevices('t1')).data[0].status).toBe('online');
      const detail = await api.getById('t1');
      expect(detail.data.version).toBe('2.0.0');
      expect(detail.data.variables).toHaveLength(1);
    });
  });

  describe('apply to device and sync', () => {
    it('sends replaceExisting flag and unwraps created/skipped/errors summary', async () => {
      const api = await importTemplateApi();
      const result = { deviceId: 'd1', templateVersion: '1.0.0', created: 3, skipped: 1, errors: [{ name: 'bad', message: 'invalid address' }] };
      mockPost.mockResolvedValueOnce(ok(result));

      const response = await api.apply('t1', { projectId: 'p1', deviceId: 'd1', replaceExisting: true });

      expect(mockPost).toHaveBeenCalledWith('/templates/t1/apply', {
        projectId: 'p1',
        deviceId: 'd1',
        replaceExisting: true,
      });
      expect(response.data).toEqual(result);
    });

    it('passes partial apply data without replaceExisting and propagates errors', async () => {
      const api = await importTemplateApi();
      mockPost.mockRejectedValueOnce(new Error('Missing projectId'));
      await expect(api.apply('t1', { projectId: '', deviceId: 'd1' })).rejects.toThrow('Missing projectId');
    });

    it('sends deviceIds and forceOverwrite on sync', async () => {
      const api = await importTemplateApi();
      mockPost.mockResolvedValueOnce(ok({ totalDevices: 2, synced: 1, skipped: 1, errors: [] }));

      const response = await api.sync('t1', {
        projectId: 'p1',
        deviceIds: ['d1', 'd2'],
        forceOverwrite: true,
      });

      expect(mockPost).toHaveBeenCalledWith('/templates/t1/sync', {
        projectId: 'p1',
        deviceIds: ['d1', 'd2'],
        forceOverwrite: true,
      });
      expect((response.data as any).totalDevices).toBe(2);
    });
  });

  describe('template tags and category CRUD', () => {
    it('gets all tags and index structure', async () => {
      const api = await importTemplateApi();
      mockGet.mockResolvedValueOnce(ok(['modbus', 'temperature']));
      mockGet.mockResolvedValueOnce(ok([{ id: 'industry-1' }]));

      expect((await api.getAllTags()).data).toEqual(['modbus', 'temperature']);
      expect((await api.getIndexStructure()).data).toEqual([{ id: 'industry-1' }]);
      expect(mockGet.mock.calls.map((c) => c[0])).toEqual(['/templates/tags/all', '/templates/index/structure']);
    });

    it('creates, renames and deletes a category with locale query', async () => {
      const api = await importTemplateApi();
      mockPost.mockResolvedValue(ok({ success: true }));
      mockPatch.mockResolvedValue(ok({ success: true }));
      mockDelete.mockResolvedValue({ data: ok({ success: true }) });

      await api.createCategory({ industryName: 'Energy', categoryName: 'Inverter' }, 'en-US');
      expect(mockPost).toHaveBeenCalledWith(
        '/templates/index/directory/category',
        { industryName: 'Energy', categoryName: 'Inverter' },
        { params: { locale: 'en-US' } },
      );

      await api.renameCategory({ industryName: 'Energy', oldCategoryName: 'Inverter', newCategoryName: 'Solar' });
      expect(mockPatch).toHaveBeenCalledWith(
        '/templates/index/directory/category',
        { industryName: 'Energy', oldCategoryName: 'Inverter', newCategoryName: 'Solar' },
        { params: undefined },
      );

      await api.deleteCategory('Energy', 'Solar', 'en-US');
      expect(mockDelete).toHaveBeenCalledWith('/templates/index/directory/category', {
        params: { industryName: 'Energy', categoryName: 'Solar', locale: 'en-US' },
      });
    });

    it('propagates category deletion failures', async () => {
      const api = await importTemplateApi();
      mockDelete.mockRejectedValueOnce(new Error('Category not empty'));
      await expect(api.deleteCategory('Energy', 'Solar')).rejects.toThrow('Category not empty');
    });

    it('reloads and rebuilds the template index', async () => {
      const api = await importTemplateApi();
      mockPost.mockResolvedValueOnce(ok({ locales: ['zh-CN', 'en-US'], loaded: 12 }));
      mockPost.mockResolvedValueOnce(ok({ rebuilt: true }));

      expect((await api.reload()).data.loaded).toBe(12);
      expect(mockPost.mock.calls[0][0]).toBe('/templates/reload');
      expect((await api.rebuildIndex()).data.rebuilt).toBe(true);
      expect(mockPost.mock.calls[1][2]).toEqual({ params: undefined });
    });
  });

  describe('version history inputs', () => {
    it('provides versioned template detail even when variables is a JSON string', async () => {
      const api = await importTemplateApi();
      mockGet.mockResolvedValueOnce(ok({
        id: 't1',
        version: '1.2.0',
        status: 'published',
        variables: '[{"name":"temp","address":"40001"}]',
      }));

      const response = await api.getById('t1');
      expect(response.data.version).toBe('1.2.0');
      expect(JSON.parse(response.data.variables as any)).toHaveLength(1);
    });
  });
});
