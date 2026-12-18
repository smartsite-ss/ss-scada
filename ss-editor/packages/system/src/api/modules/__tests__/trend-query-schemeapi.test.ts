// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AxiosInstance } from 'axios';

// ======================== Mock axios client ========================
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

vi.mock('../../client', () => ({
  default: mockClient,
}));

async function importTrendQuerySchemeApi() {
  const mod = await import('../trend-query-scheme.api');
  return mod.trendQuerySchemeApi;
}

// ======================== Fixtures ========================
const SCHEME_FIXTURE: any = {
  id: 'scheme-1',
  name: 'DailyTrend',
  projectId: 'project-1',
  deviceId: 'device-1',
  tagIds: '["tag-1","tag-2"]',
  startTime: null,
  endTime: null,
  interpolationMode: 'raw',
  interpolationInterval: 3600000,
  presetRange: 'rt-60min',
  createdAt: '2026-07-22T00:00:00.000Z',
  updatedAt: '2026-07-22T00:00:00.000Z',
  createdBy: 'user-1',
};

const CREATE_DTO: any = {
  name: 'DailyTrend',
  projectId: 'project-1',
  deviceId: 'device-1',
  tagIds: ['tag-1', 'tag-2'],
  interpolationMode: 'raw',
  interpolationInterval: 3600000,
  presetRange: 'rt-60min',
};

describe('trendQuerySchemeApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('list', () => {
    it('calls GET /trend-query-schemes with the projectId parameter', async () => {
      const api = await importTrendQuerySchemeApi();
      mockGet.mockResolvedValueOnce({ data: { code: 0, data: [SCHEME_FIXTURE], message: 'ok' } });

      const result = await api.list('project-1');

      expect(mockGet, 'GET should target the scheme collection').toHaveBeenCalledWith(
        '/trend-query-schemes', { params: { projectId: 'project-1' } },
      );
      expect(result, 'wrapped list should be unwrapped').toEqual([SCHEME_FIXTURE]);
      expect(result[0].id, 'scheme id should be preserved').toBe('scheme-1');
    });

    it('unwraps a bare array response', async () => {
      const api = await importTrendQuerySchemeApi();
      mockGet.mockResolvedValueOnce({ data: [SCHEME_FIXTURE] });

      const result = await api.list('project-2');

      expect(result, 'bare array should be returned unchanged').toEqual([SCHEME_FIXTURE]);
      expect(mockGet.mock.calls[0][1], 'params should contain the projectId').toEqual({ params: { projectId: 'project-2' } });
    });

    it('returns an empty array when the response has no data', async () => {
      const api = await importTrendQuerySchemeApi();
      mockGet.mockResolvedValueOnce({ data: {} });

      const result = await api.list('project-3');

      expect(result, 'missing data wrapper should fall back to the raw response').toEqual({});
    });
  });

  describe('create', () => {
    it('calls POST /trend-query-schemes with the DTO and unwraps the result', async () => {
      const api = await importTrendQuerySchemeApi();
      mockPost.mockResolvedValueOnce({ data: { code: 0, data: SCHEME_FIXTURE, message: 'ok' } });

      const result = await api.create(CREATE_DTO);

      expect(mockPost, 'POST should target the scheme collection').toHaveBeenCalledWith('/trend-query-schemes', CREATE_DTO);
      expect(result, 'wrapped scheme should be unwrapped').toEqual(SCHEME_FIXTURE);
    });

    it('returns bare response data when no data wrapper exists', async () => {
      const api = await importTrendQuerySchemeApi();
      mockPost.mockResolvedValueOnce({ data: SCHEME_FIXTURE });

      const result = await api.create(CREATE_DTO);

      expect(result, 'bare scheme should be returned unchanged').toEqual(SCHEME_FIXTURE);
    });
  });

  describe('update', () => {
    it('calls PATCH /trend-query-schemes/:id with the partial DTO', async () => {
      const api = await importTrendQuerySchemeApi();
      const update = { name: 'RenamedTrend' };
      mockPatch.mockResolvedValueOnce({ data: { code: 0, data: { ...SCHEME_FIXTURE, ...update }, message: 'ok' } });

      const result = await api.update('scheme-1', update);

      expect(mockPatch, 'PATCH should target the scheme detail').toHaveBeenCalledWith('/trend-query-schemes/scheme-1', update);
      expect(result.name, 'updated name should be returned').toBe('RenamedTrend');
    });

    it('unwraps a bare update response', async () => {
      const api = await importTrendQuerySchemeApi();
      mockPatch.mockResolvedValueOnce({ data: SCHEME_FIXTURE });

      const result = await api.update('scheme-2', { presetRange: 'rt-30min' });

      expect(result, 'bare scheme should be returned unchanged').toEqual(SCHEME_FIXTURE);
      expect(mockPatch.mock.calls[0][0], 'scheme id should be in the URL').toBe('/trend-query-schemes/scheme-2');
    });
  });

  describe('delete', () => {
    it('calls DELETE /trend-query-schemes/:id and unwraps the result', async () => {
      const api = await importTrendQuerySchemeApi();
      mockDelete.mockResolvedValueOnce({ data: { code: 0, data: { success: true }, message: 'ok' } });

      const result = await api.delete('scheme-1');

      expect(mockDelete, 'DELETE should target the scheme detail').toHaveBeenCalledWith('/trend-query-schemes/scheme-1');
      expect(result, 'wrapped delete result should be unwrapped').toEqual({ success: true });
    });

    it('returns bare response data for delete', async () => {
      const api = await importTrendQuerySchemeApi();
      mockDelete.mockResolvedValueOnce({ data: { success: true } });

      const result = await api.delete('scheme-2');

      expect(result, 'bare delete result should be returned unchanged').toEqual({ success: true });
      expect(mockDelete.mock.calls[0][0], 'scheme id should be in the URL').toBe('/trend-query-schemes/scheme-2');
    });
  });
});
