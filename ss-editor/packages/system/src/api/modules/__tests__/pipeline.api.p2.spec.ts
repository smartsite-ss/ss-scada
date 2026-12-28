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
} as unknown as AxiosInstance;

vi.mock('../../client', () => ({ default: mockClient }));

async function importPipelineApi() {
  const mod = await import('../pipeline.api');
  return mod.pipelineApi;
}

async function importOfflineCacheApi() {
  const mod = await import('../offline-cache.api');
  return mod.offlineCacheApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('pipelineApi and offlineCacheApi P2 metric and cache branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Pipeline metrics /system/pipeline-metrics', () => {
    it('requests Prometheus text with identity transformResponse', async () => {
      const api = await importPipelineApi();
      const text = '# HELP pipeline_reads_total\npipeline_reads_total 42\n';
      mockGet.mockResolvedValueOnce({ data: text });

      const result = await api.getPrometheusMetrics();

      expect(mockGet).toHaveBeenCalledWith('/pipeline/metrics', {
        responseType: 'text',
        transformResponse: expect.any(Function),
      });
      expect(result).toBe(text);
    });

    it('returns an empty Prometheus body without unwrapping', async () => {
      const api = await importPipelineApi();
      mockGet.mockResolvedValueOnce({ data: '' });
      await expect(api.getPrometheusMetrics()).resolves.toBe('');
    });

    it('unwraps JSON snapshot, percentiles and protocol summaries', async () => {
      const api = await importPipelineApi();
      mockGet.mockResolvedValueOnce(ok({ totalRuns: 10 }));
      mockGet.mockResolvedValueOnce(ok([{ step: 'read', p50: 1, p95: 2, p99: 3 }]));
      mockGet.mockResolvedValueOnce(ok([{ protocol: 'modbus-tcp', count: 5 }]));

      expect((await api.getJsonMetrics()).data.totalRuns).toBe(10);
      expect((await api.getPercentiles()).data[0].p99).toBe(3);
      expect((await api.getProtocols()).data[0].protocol).toBe('modbus-tcp');
      expect(mockGet.mock.calls.map((c) => c[0])).toEqual([
        '/pipeline/metrics/json',
        '/pipeline/metrics/percentiles',
        '/pipeline/metrics/protocols',
      ]);
    });

    it('omits limit param for breakdowns when undefined and passes zero verbatim', async () => {
      const api = await importPipelineApi();
      mockGet.mockResolvedValue(ok([]));

      await api.getBreakdowns();
      expect(mockGet.mock.calls[0][1]).toEqual({ params: undefined });

      await api.getBreakdowns(0);
      expect(mockGet.mock.calls[1][1]).toEqual({ params: { limit: 0 } });

      await api.getBreakdowns(100);
      expect(mockGet.mock.calls[2][1]).toEqual({ params: { limit: 100 } });
    });

    it('requests diagnostic and protocol-specific metrics with query param', async () => {
      const api = await importPipelineApi();
      mockGet.mockResolvedValueOnce(ok({ conclusions: [], schedulerTasks: [] }));
      mockGet.mockResolvedValueOnce(ok({ protocol: 's7', reads: 100 }));

      expect((await api.getDiagnostic()).data).toEqual({ conclusions: [], schedulerTasks: [] });
      expect(mockGet.mock.calls[0][0]).toBe('/pipeline/metrics/diagnostic');

      expect((await api.getProtocolMetrics('s7')).data.reads).toBe(100);
      expect(mockGet.mock.calls[1]).toEqual([
        '/pipeline/metrics/protocol',
        { params: { protocol: 's7' } },
      ]);
    });

    it('propagates metric endpoint errors', async () => {
      const api = await importPipelineApi();
      mockGet.mockRejectedValueOnce(new Error('Metrics collector unavailable'));
      await expect(api.getJsonMetrics()).rejects.toThrow('Metrics collector unavailable');
    });
  });

  describe('Offline message cache', () => {
    it('gets stats, flushes with undefined or bounded maxBatch, and clears the buffer', async () => {
      const api = await importOfflineCacheApi();
      mockGet.mockResolvedValueOnce(ok({ cachedCount: 5, maxSize: 1000 }));
      mockPost.mockResolvedValue(ok({ flushed: 3, remaining: 2 }));
      mockDelete.mockResolvedValueOnce(ok(null));

      expect((await api.getStats()).data.cachedCount).toBe(5);
      expect(mockGet).toHaveBeenCalledWith('/pipeline/offline-cache/stats');

      await api.flush();
      expect(mockPost.mock.calls[0]).toEqual([
        '/pipeline/offline-cache/flush',
        undefined,
        { params: { maxBatch: undefined } },
      ]);

      await api.flush(0);
      expect(mockPost.mock.calls[1][2]).toEqual({ params: { maxBatch: 0 } });

      await api.flush(50);
      expect(mockPost.mock.calls[2][2]).toEqual({ params: { maxBatch: 50 } });

      await api.clear();
      expect(mockDelete).toHaveBeenCalledWith('/pipeline/offline-cache');
    });

    it('propagates flush and clear errors', async () => {
      const api = await importOfflineCacheApi();
      mockPost.mockRejectedValueOnce(new Error('Flush failed'));
      await expect(api.flush()).rejects.toThrow('Flush failed');

      mockDelete.mockRejectedValueOnce(new Error('Clear failed'));
      await expect(api.clear()).rejects.toThrow('Clear failed');
    });
  });
});
