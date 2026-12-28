// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AxiosInstance } from 'axios';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPut = vi.fn();
const mockPatch = vi.fn();
const mockDelete = vi.fn();

const mockClient = {
  get: mockGet,
  post: mockPost,
  put: mockPut,
  patch: mockPatch,
  delete: mockDelete,
  defaults: { baseURL: '/api/v1' },
} as unknown as AxiosInstance;

vi.mock('../../client', () => ({ default: mockClient }));

async function importProjectApi() {
  const mod = await import('../project.api');
  return mod.projectApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('projectApi P2 boundary, exception and integration branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('CRUD and pagination', () => {
    it('omits includeDisabled by default when listing projects', async () => {
      const api = await importProjectApi();
      mockGet.mockResolvedValueOnce(ok({ list: [], total: 0 }));

      const result = await api.list({ page: 1, pageSize: 20 });

      expect(mockGet).toHaveBeenCalledWith('/projects', { params: { page: 1, pageSize: 20 } });
      expect(result.data).toEqual({ list: [], total: 0 });
    });

    it('adds includeDisabled=true string when requested', async () => {
      const api = await importProjectApi();
      mockGet.mockResolvedValueOnce(ok({ list: [], total: 2 }));

      await api.list({ page: 2, pageSize: 10, keyword: 'plant' }, true);

      expect(mockGet).toHaveBeenCalledWith('/projects', {
        params: { page: 2, pageSize: 10, keyword: 'plant', includeDisabled: 'true' },
      });
    });

    it('unwraps overview response when wrapped and falls back to raw body', async () => {
      const api = await importProjectApi();
      const overview = { projectCount: 1, deviceStats: { total: 3 } };
      mockGet.mockResolvedValueOnce(ok(overview));
      expect(await api.getOverview()).toEqual(overview);

      mockGet.mockResolvedValueOnce({ data: overview });
      expect(await api.getOverview()).toEqual(overview);
    });

    it('passes partial update DTO verbatim to PATCH /projects/:id', async () => {
      const api = await importProjectApi();
      mockPatch.mockResolvedValueOnce(ok({ projectId: 'p1' }));

      await api.update('p1', { enabled: false });

      expect(mockPatch).toHaveBeenCalledWith('/projects/p1', { enabled: false });
    });

    it('propagates create and update rejections instead of swallowing them', async () => {
      const api = await importProjectApi();
      const err = new Error('Duplicate project name');
      mockPost.mockRejectedValueOnce(err);
      await expect(api.create({ projectName: 'dup' })).rejects.toThrow('Duplicate project name');

      mockPatch.mockRejectedValueOnce(err);
      await expect(api.update('p1', { version: '2.0.0' })).rejects.toThrow('Duplicate project name');
    });

    it('checkProjectExists resolves true on success and false on rejection', async () => {
      const api = await importProjectApi();
      mockGet.mockResolvedValueOnce(ok({ projectId: 'p1' }));
      await expect(api.checkProjectExists('p1')).resolves.toBe(true);

      mockGet.mockRejectedValueOnce(new Error('404'));
      await expect(api.checkProjectExists('missing')).resolves.toBe(false);
    });
  });

  describe('default project branches', () => {
    it('returns null projectId when no default project is configured', async () => {
      const api = await importProjectApi();
      mockGet.mockResolvedValueOnce(ok({ projectId: null }));

      const result = await api.getDefaultProject();

      expect(mockGet).toHaveBeenCalledWith('/projects/default-config');
      expect(result.data.projectId).toBeNull();
    });

    it('sends projectId in PUT body and uses DELETE to clear the default', async () => {
      const api = await importProjectApi();
      mockPut.mockResolvedValueOnce(ok({ success: true, projectId: 'p2' }));
      mockDelete.mockResolvedValueOnce(ok({ success: true }));

      expect((await api.setDefaultProject('p2')).data).toEqual({ success: true, projectId: 'p2' });
      expect(mockPut).toHaveBeenCalledWith('/projects/default-config', { projectId: 'p2' });

      expect((await api.clearDefaultProject()).data).toEqual({ success: true });
      expect(mockDelete).toHaveBeenCalledWith('/projects/default-config');
    });

    it('propagates errors when setting or clearing the default project fails', async () => {
      const api = await importProjectApi();
      mockPut.mockRejectedValueOnce(new Error('Project disabled'));
      await expect(api.setDefaultProject('disabled')).rejects.toThrow('Project disabled');

      mockDelete.mockRejectedValueOnce(new Error('Forbidden'));
      await expect(api.clearDefaultProject()).rejects.toThrow('Forbidden');
    });
  });

  describe('resource diagnosis and repair', () => {
    it('unwraps diagnose result for healthy, degraded and error states', async () => {
      const api = await importProjectApi();
      for (const health of ['healthy', 'degraded', 'error']) {
        mockPost.mockResolvedValueOnce(ok({ health, missing: ['rtdb'] }));
        const result = await api.diagnose('p1');
        expect(mockPost).toHaveBeenCalledWith('/projects/p1/diagnose');
        expect(result.health).toBe(health);
      }
    });

    it('unwraps manage info including dbMode and resource paths', async () => {
      const api = await importProjectApi();
      const info = { projectId: 'p1', dbMode: 'sqlite', databasePath: '/data/p1.db', pageCount: 0 };
      mockGet.mockResolvedValueOnce(ok(info));

      const result = await api.getManageInfo('p1');

      expect(mockGet).toHaveBeenCalledWith('/projects/p1/manage-info');
      expect(result).toEqual(info);
    });

    it('omits resources in init body when called without arguments', async () => {
      const api = await importProjectApi();
      mockPost.mockResolvedValueOnce(ok({ initialized: ['db'], skipped: [], warnings: [] }));

      const result = await api.initResources('p1');

      expect(mockPost).toHaveBeenCalledWith('/projects/p1/init-resources', {});
      expect(result.initialized).toEqual(['db']);
    });

    it('passes a targeted resource list to initResources', async () => {
      const api = await importProjectApi();
      mockPost.mockResolvedValueOnce(ok({ initialized: [], skipped: ['db'], warnings: ['already exists'] }));

      const result = await api.initResources('p1', ['db', 'rtdb']);

      expect(mockPost).toHaveBeenCalledWith('/projects/p1/init-resources', { resources: ['db', 'rtdb'] });
      expect(result.warnings).toEqual(['already exists']);
    });

    it('propagates diagnose failures so the view can display an error', async () => {
      const api = await importProjectApi();
      mockPost.mockRejectedValueOnce(new Error('Diagnosis timed out'));
      await expect(api.diagnose('p1')).rejects.toThrow('Diagnosis timed out');
    });
  });

  describe('export and import ZIP branches', () => {
    it('requests blob with unlimited timeout and no query when export options are omitted', async () => {
      const api = await importProjectApi();
      const blob = new Blob(['zip'], { type: 'application/zip' });
      mockPost.mockResolvedValueOnce({ data: blob });

      const result = await api.exportProjectZip('p1');

      expect(mockPost).toHaveBeenCalledWith('/projects/p1/export', null, {
        responseType: 'blob',
        timeout: 0,
      });
      expect(result).toBe(blob);
    });

    it('serializes only defined boolean export options', async () => {
      const api = await importProjectApi();
      mockPost.mockResolvedValueOnce({ data: new Blob(['zip']) });

      await api.exportProjectZip('p1', {
        includePages: true,
        includeProjectDb: false,
        includeRtdb: undefined,
      });

      expect(mockPost.mock.calls[0][0]).toBe('/projects/p1/export?includePages=true&includeProjectDb=false');
    });

    it('sends multipart form data with overwrite=false by default when importing a project ZIP', async () => {
      const api = await importProjectApi();
      const file = new File(['zip'], 'project.zip', { type: 'application/zip' });
      mockPost.mockResolvedValueOnce(ok({ projectId: 'p1' }));

      await api.importProjectZip(file);

      expect(mockPost.mock.calls[0][0]).toBe('/projects/import?overwrite=false');
      const body = mockPost.mock.calls[0][1] as FormData;
      expect(body).toBeInstanceOf(FormData);
      expect(body.get('file')).toBe(file);
      expect(mockPost.mock.calls[0][2]).toEqual({
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 0,
      });
    });

    it('uses overwrite=true for import and for page ZIP import', async () => {
      const api = await importProjectApi();
      const file = new File(['zip'], 'pages.zip');
      mockPost.mockResolvedValue(ok({ importedCount: 2, warnings: [] }));

      await api.importProjectZip(file, true);
      expect(mockPost.mock.calls[0][0]).toBe('/projects/import?overwrite=true');

      await api.importPagesZip('p1', file, true);
      expect(mockPost.mock.calls[1][0]).toBe('/projects/p1/pages/import?overwrite=true');
      expect((mockPost.mock.calls[1][1] as FormData).get('file')).toBe(file);
    });

    it('propagates ZIP export and import failures', async () => {
      const api = await importProjectApi();
      mockPost.mockRejectedValueOnce(new Error('Corrupt archive'));
      await expect(api.importProjectZip(new File(['bad'], 'bad.zip'))).rejects.toThrow('Corrupt archive');

      mockPost.mockRejectedValueOnce(new Error('Disk full'));
      await expect(api.exportPagesZip('p1')).rejects.toThrow('Disk full');
    });
  });

  describe('image upload and URL', () => {
    it('uploads cover image as FormData and builds the direct image URL', async () => {
      const api = await importProjectApi();
      const file = new File(['png'], 'cover.png', { type: 'image/png' });
      mockPost.mockResolvedValueOnce(ok({ success: true, image: '/api/v1/projects/p1/image' }));

      const result = await api.uploadImage('p1', file);

      expect(mockPost.mock.calls[0][0]).toBe('/projects/p1/image');
      expect((mockPost.mock.calls[0][1] as FormData).get('file')).toBe(file);
      expect(result.data.image).toContain('/projects/p1/image');
      expect(api.getImageUrl('p1')).toBe('/api/v1/projects/p1/image');
    });
  });
});
