// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AxiosInstance } from 'axios';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPut = vi.fn();

const mockClient = {
  get: mockGet,
  post: mockPost,
  put: mockPut,
  defaults: { baseURL: '/api/v1' },
} as unknown as AxiosInstance;

vi.mock('../../client', () => ({ default: mockClient }));

async function importKbApi() {
  const mod = await import('../kb.api');
  return mod.kbApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('kbApi P2 product/lang/tree/search and URL encoding branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads products, langs and tree with optional product/lang parameters', async () => {
    const api = await importKbApi();
    mockGet.mockResolvedValue(ok({ products: [], defaultProduct: 'ss-data' }));

    await api.getProducts();
    await api.getLangs();
    await api.getLangs('ss-data');
    await api.getTree();
    await api.getTree('ss-data', 'en-US');

    expect(mockGet.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ['/kb/products', undefined],
      ['/kb/langs', { params: {} }],
      ['/kb/langs', { params: { product: 'ss-data' } }],
      ['/kb/tree', { params: {} }],
      ['/kb/tree', { params: { product: 'ss-data', lang: 'en-US' } }],
    ]);
  });

  it('handles null route-match results and empty search queries', async () => {
    const api = await importKbApi();
    mockGet.mockResolvedValueOnce(ok(null));
    mockGet.mockResolvedValueOnce(ok([]));

    expect((await api.matchRoute('/system/unknown', 'ss-data', 'zh-CN')).data).toBeNull();
    expect(mockGet.mock.calls[0]).toEqual([
      '/kb/route-match',
      { params: { path: '/system/unknown', product: 'ss-data', lang: 'zh-CN' } },
    ]);

    expect((await api.search('', 'ss-data')).data).toEqual([]);
    expect(mockGet.mock.calls[1]).toEqual(['/kb/search', { params: { q: '', product: 'ss-data' } }]);
  });

  it('encodes article id in path and omits optional product in update body', async () => {
    const api = await importKbApi();
    mockGet.mockResolvedValueOnce(ok({ id: 'a/1', fallback: true }));
    mockPut.mockResolvedValueOnce(ok({ id: 'a/1', content: '# Updated' }));
    mockPut.mockResolvedValueOnce(ok({ id: 'a/1', content: '# Updated' }));

    expect((await api.getArticle('a/1', 'ss-data', 'en-US')).data.fallback).toBe(true);
    expect(mockGet).toHaveBeenCalledWith('/kb/article/a%2F1', {
      params: { product: 'ss-data', lang: 'en-US' },
    });

    await api.updateArticle('a/1', '# Updated', 'zh-CN');
    expect(mockPut.mock.calls[0]).toEqual(['/kb/article/a%2F1', { content: '# Updated', lang: 'zh-CN' }]);

    await api.updateArticle('a/1', '# Updated', 'zh-CN', 'ss-data');
    expect(mockPut.mock.calls[1][1]).toEqual({ content: '# Updated', lang: 'zh-CN', product: 'ss-data' });
  });

  it('uploads base64 images and builds image URLs with optional product', async () => {
    const api = await importKbApi();
    mockPost.mockResolvedValueOnce(ok({ url: '03-device/images/a.png' }));

    await api.uploadImage('a.png', 'iVBORw==', '03-device', 'zh-CN');
    expect(mockPost).toHaveBeenCalledWith('/kb/upload-image', {
      filename: 'a.png',
      base64: 'iVBORw==',
      moduleId: '03-device',
      lang: 'zh-CN',
    });

    expect(api.buildImageUrl('03-device/images/a.png', 'zh-CN')).toBe(
      '/api/v1/kb/image?path=03-device%2Fimages%2Fa.png&lang=zh-CN',
    );
    expect(api.buildImageUrl('03-device/images/a.png', 'en-US', 'ss-data')).toBe(
      '/api/v1/kb/image?path=03-device%2Fimages%2Fa.png&lang=en-US&product=ss-data',
    );
  });

  it('propagates article loading and upload errors', async () => {
    const api = await importKbApi();
    mockGet.mockRejectedValueOnce(new Error('Article not found'));
    await expect(api.getArticle('missing')).rejects.toThrow('Article not found');

    mockPost.mockRejectedValueOnce(new Error('Image too large'));
    await expect(api.uploadImage('big.png', 'x', 'm', 'zh-CN')).rejects.toThrow('Image too large');
  });
});
