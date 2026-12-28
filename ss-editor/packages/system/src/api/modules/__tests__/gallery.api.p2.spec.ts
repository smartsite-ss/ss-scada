// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AxiosInstance } from 'axios';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockDelete = vi.fn();

const mockClient = {
  get: mockGet,
  post: mockPost,
  delete: mockDelete,
  defaults: { baseURL: '/api/v1' },
} as unknown as AxiosInstance;

vi.mock('../../client', () => ({ default: mockClient }));

async function importGalleryApi() {
  const mod = await import('../gallery.api');
  return mod.galleryApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('galleryApi P2 hierarchy, upload, delete and URL encoding branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists formats, categories and images with the three-level hierarchy', async () => {
    const api = await importGalleryApi();
    mockGet.mockResolvedValueOnce(ok([{ id: 'png', name: 'PNG', imageCount: 2 }]));
    mockGet.mockResolvedValueOnce(ok([{ id: 'pump', name: 'Pump', imageCount: 1 }]));
    mockGet.mockResolvedValueOnce(ok([{ fileName: 'p1.png', url: '/api/v1/gallery/image', size: 128 }]));

    expect((await api.listFormats()).data[0].id).toBe('png');
    expect(mockGet.mock.calls[0][0]).toBe('/gallery/formats');

    expect((await api.listCategories('png')).data[0].id).toBe('pump');
    expect(mockGet.mock.calls[1]).toEqual(['/gallery/categories', { params: { format: 'png' } }]);

    expect((await api.listImages('png', 'pump')).data[0].fileName).toBe('p1.png');
    expect(mockGet.mock.calls[2]).toEqual(['/gallery/images', { params: { format: 'png', category: 'pump' } }]);
  });

  it('uploads base64 payload and deletes by query params', async () => {
    const api = await importGalleryApi();
    mockPost.mockResolvedValueOnce(ok({ fileName: 'new.png' }));
    mockDelete.mockResolvedValueOnce(ok({ deleted: true }));

    const payload = { format: 'svg', category: 'valve', fileName: 'new.svg', base64: 'PHN2Zz48L3N2Zz4=' };
    expect((await api.uploadImage(payload)).data.fileName).toBe('new.png');
    expect(mockPost).toHaveBeenCalledWith('/gallery/upload', payload);

    expect((await api.deleteImage('svg', 'valve', 'new.svg')).data.deleted).toBe(true);
    expect(mockDelete).toHaveBeenCalledWith('/gallery/images', {
      params: { format: 'svg', category: 'valve', fileName: 'new.svg' },
    });
  });

  it('encodes special characters in image and download URLs', async () => {
    const api = await importGalleryApi();
    const fileName = '泵 1&2.png';

    const imageUrl = api.buildImageUrl('png', 'pump', fileName);
    const downloadUrl = api.buildDownloadUrl('png', 'pump', fileName);

    expect(imageUrl).toBe('/api/v1/gallery/image?format=png&category=pump&fileName=%E6%B3%B5+1%262.png');
    expect(downloadUrl).toBe('/api/v1/gallery/download?format=png&category=pump&fileName=%E6%B3%B5+1%262.png');
  });

  it('propagates upload and delete failures', async () => {
    const api = await importGalleryApi();
    mockPost.mockRejectedValueOnce(new Error('File too large'));
    await expect(api.uploadImage({ format: 'png', category: 'pump', fileName: 'big.png', base64: 'x' }))
      .rejects.toThrow('File too large');

    mockDelete.mockRejectedValueOnce(new Error('Forbidden'));
    await expect(api.deleteImage('png', 'pump', 'p1.png')).rejects.toThrow('Forbidden');
  });
});
