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

async function importPageApi() {
  const mod = await import('../page.api');
  return mod.pageApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('pageApi P2 cache, multipart and boundary branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('request-level Promise cache', () => {
    it('deduplicates concurrent identical listPages calls within the 5s TTL', async () => {
      const api = await importPageApi();
      mockGet.mockResolvedValueOnce(ok({ success: true, pages: [] }));

      const [r1, r2] = await Promise.all([api.listPages('p-cached-dedup'), api.listPages('p-cached-dedup')]);

      expect(mockGet).toHaveBeenCalledTimes(1);
      expect(r1).toBe(r2);
    });

    it('uses separate cache keys for root pages and grouped pages', async () => {
      const api = await importPageApi();
      mockGet.mockResolvedValue(ok({ success: true, pages: [] }));

      await api.listPages('p-cache-keys');
      await api.listPages('p-cache-keys', 'group-a');
      await api.listPages('p-cache-keys', 'group-a');

      expect(mockGet).toHaveBeenCalledTimes(2);
      expect(mockGet).toHaveBeenCalledWith('/projects/p-cache-keys/pages', { params: {} });
      expect(mockGet).toHaveBeenCalledWith('/projects/p-cache-keys/pages', { params: { group: 'group-a' } });
    });

    it('invalidates list and read caches after createGroup and deleteGroup', async () => {
      const api = await importPageApi();
      const projectId = 'p-cache-group';
      mockGet.mockResolvedValue(ok({ success: true, pages: [], groups: [] }));
      mockPost.mockResolvedValue(ok({}));
      mockDelete.mockResolvedValue({ data: ok({}) });

      await api.listGroups(projectId);
      await api.listPages(projectId);
      await api.readPage(projectId, 'main');
      await api.createGroup(projectId, 'g1');
      await api.listGroups(projectId);

      expect(mockGet.mock.calls.filter((c) => c[0] === `/projects/${projectId}/pages/groups`)).toHaveLength(2);

      await api.listPages(projectId, 'g1');
      await api.deleteGroup(projectId, 'g1');
      expect(mockDelete).toHaveBeenCalledWith(`/projects/${projectId}/pages/groups/g1`);
      // Group-scoped pages cache is invalidated on deleteGroup: root + first group fetch + refetch after delete
      await api.listPages(projectId, 'g1');
      expect(mockGet.mock.calls.filter((c) => c[0] === `/projects/${projectId}/pages`)).toHaveLength(3);
    });

    it('invalidates readPage cache on renamePage, movePage and deletePage', async () => {
      const api = await importPageApi();
      const projectId = 'p-cache-rename';
      mockGet.mockResolvedValue(ok({ success: true, data: {} }));
      mockPatch.mockResolvedValue(ok({}));
      mockDelete.mockResolvedValue({ data: ok({}) });

      await api.readPage(projectId, 'old');
      await api.renamePage(projectId, 'old', 'new');
      await api.readPage(projectId, 'old');
      await api.readPage(projectId, 'new');

      expect(mockGet.mock.calls.filter((c) => c[0] === `/projects/${projectId}/pages/old`)).toHaveLength(2);
      expect(mockGet.mock.calls.filter((c) => c[0] === `/projects/${projectId}/pages/new`)).toHaveLength(1);
      expect(mockPatch).toHaveBeenCalledWith(
        `/projects/${projectId}/pages/old/rename`,
        { newName: 'new' },
        { params: {} },
      );

      await api.movePage(projectId, 'old', 'g1', 'g2');
      expect(mockPatch).toHaveBeenCalledWith(
        `/projects/${projectId}/pages/old/move`,
        { toGroup: 'g2' },
        { params: { fromGroup: 'g1' } },
      );

      await api.deletePage(projectId, 'new', 'g2');
      expect(mockDelete).toHaveBeenCalledWith(`/projects/${projectId}/pages/new`, { params: { group: 'g2' } });
    });
  });

  describe('save paths and encoded page names', () => {
    it('uses plain JSON when no preview file is supplied', async () => {
      const api = await importPageApi();
      mockPost.mockResolvedValueOnce(ok({ success: true }));
      const pages = [{ name: 'main' }];

      await api.saveAllPages('p1', pages, { groupName: 'g1' });

      expect(mockPost).toHaveBeenCalledWith('/projects/p1/pages/save', { pages }, { params: { group: 'g1' } });
    });

    it('uses multipart FormData with pagesJson and optional preview metadata', async () => {
      const api = await importPageApi();
      mockPost.mockResolvedValueOnce(ok({ success: true }));
      const preview = new Blob(['img'], { type: 'image/png' });
      const small = new Blob(['small'], { type: 'image/png' });

      await api.saveAllPages('p1', [{ name: 'main' }], {
        previewPageName: 'main',
        previewPageId: 'pg-1',
        preview,
        previewSmall: small,
      });

      expect(mockPost.mock.calls[0][0]).toBe('/projects/p1/pages/save');
      const body = mockPost.mock.calls[0][1] as FormData;
      expect(body).toBeInstanceOf(FormData);
      expect(body.get('pagesJson')).toBe(JSON.stringify([{ name: 'main' }]));
      expect(body.get('previewPageName')).toBe('main');
      expect(body.get('previewPageId')).toBe('pg-1');
      // jsdom normalizes appended Blob values into File entries
      expect(body.get('preview')).toBeInstanceOf(File);
      expect((body.get('preview') as File).size).toBe(preview.size);
      expect(body.get('previewSmall')).toBeInstanceOf(File);
      expect((body.get('previewSmall') as File).size).toBe(small.size);
      // Content-Type must be generated by the browser with a boundary, not hard-coded
      expect(mockPost.mock.calls[0][2]).toEqual({ params: {} });
    });

    it('encodes special characters in pageName for read, save, background and preview uploads', async () => {
      const api = await importPageApi();
      mockGet.mockResolvedValue(ok({ success: true }));
      mockPost.mockResolvedValue(ok({ success: true }));
      const name = '车间 1/主页面';
      const encoded = encodeURIComponent(name);

      await api.readPage('p1', name);
      expect(mockGet.mock.calls[0][0]).toBe(`/projects/p1/pages/${encoded}`);

      await api.savePage('p1', name, { width: 1920 });
      expect(mockPost.mock.calls[0][0]).toBe(`/projects/p1/pages/save/${encoded}`);
      expect((mockPost.mock.calls[0][1] as FormData).get('page')).toBe(JSON.stringify({ width: 1920 }));

      await api.uploadBackground('p1', name, new Blob(['bg']), 'g1');
      expect(mockPost.mock.calls[1][0]).toBe(`/projects/p1/pages/${encoded}/background`);
      expect(mockPost.mock.calls[1][2]).toEqual({ params: { group: 'g1' } });

      await api.uploadPreview('p1', name, new Blob(['p']), new Blob(['s']));
      expect(mockPost.mock.calls[2][0]).toBe(`/projects/p1/pages/${encoded}/preview`);
      expect((mockPost.mock.calls[2][1] as FormData).get('smallFile')).toBeInstanceOf(Blob);
    });
  });

  describe('batch reads, outline and error propagation', () => {
    it('posts batchReadPages with names and optional groupName', async () => {
      const api = await importPageApi();
      mockPost.mockResolvedValueOnce(ok({ success: true, pages: [] }));

      await api.batchReadPages('p1', ['a', 'b'], 'g1');

      expect(mockPost).toHaveBeenCalledWith('/projects/p1/pages/batch-read', {
        names: ['a', 'b'],
        groupName: 'g1',
      });
    });

    it('handles empty batchReadPages names without throwing', async () => {
      const api = await importPageApi();
      mockPost.mockResolvedValueOnce(ok({ success: true, pages: [] }));

      const result = await api.batchReadPages('p1', []);
      expect(result.data.pages).toEqual([]);
      expect(mockPost).toHaveBeenCalledWith('/projects/p1/pages/batch-read', {
        names: [],
        groupName: undefined,
      });
    });

    it('exposes outline, readAllPages and projectsDir endpoints', async () => {
      const api = await importPageApi();
      mockGet.mockResolvedValueOnce(ok({ totalPageCount: 0 }));
      mockGet.mockResolvedValueOnce(ok({ pages: [] }));
      mockGet.mockResolvedValueOnce(ok({ projectsDir: '/data', exists: true }));

      expect((await api.getProjectOutline('p1')).data.totalPageCount).toBe(0);
      expect((await api.readAllPages('p1')).data.pages).toEqual([]);
      expect((await api.getProjectsDir('p1')).data.exists).toBe(true);
      expect(mockGet.mock.calls.map((c) => c[0])).toEqual([
        '/projects/p1/pages/outline',
        '/projects/p1/pages/all/data',
        '/projects/p1/pages/projects-dir',
      ]);
    });

    it('rejects saveAllPages when the server returns an error', async () => {
      const api = await importPageApi();
      mockPost.mockRejectedValueOnce(new Error('Page name conflict'));
      await expect(api.saveAllPages('p1', [])).rejects.toThrow('Page name conflict');
    });

    it('propagates rejected listPages Promise to all concurrent callers', async () => {
      const api = await importPageApi();
      mockGet.mockRejectedValueOnce(new Error('500'));

      const errors = await Promise.allSettled([api.listPages('p-cache-error'), api.listPages('p-cache-error')]);
      expect(errors.every((e) => e.status === 'rejected')).toBe(true);
      expect(mockGet).toHaveBeenCalledTimes(1);
    });
  });
});
