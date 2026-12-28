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

async function importDeviceApi() {
  const mod = await import('../device.api');
  return mod.deviceApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('deviceApi P2 status, diagnostics, template sync and control-log branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('status, statistics and query parameter mapping', () => {
    it('maps keyword to search and joins groupIds only when non-empty', async () => {
      const api = await importDeviceApi();
      mockGet.mockResolvedValueOnce(ok({ list: [], total: 0 }));

      await api.list('p1', {
        page: 1,
        pageSize: 50,
        keyword: 'pump',
        groupIds: ['g1', 'g2'],
        sortBy: 'name',
        sortOrder: 'asc',
      });

      expect(mockGet).toHaveBeenCalledWith('/projects/p1/devices', {
        params: {
          page: 1,
          pageSize: 50,
          search: 'pump',
          sortBy: 'name',
          sortOrder: 'asc',
          groupId: undefined,
          groupIds: 'g1,g2',
        },
      });
    });

    it('omits groupIds query when the array is empty and uses undefined params without filters', async () => {
      const api = await importDeviceApi();
      mockGet.mockResolvedValue(ok({ list: [], total: 0 }));

      await api.list('p1', { page: 1, pageSize: 10, groupIds: [] });
      expect(mockGet.mock.calls[0][1].params.groupIds).toBeUndefined();

      await api.list('p1');
      expect(mockGet.mock.calls[1][1]).toEqual({ params: undefined });
    });

    it('returns device status counts for all five states', async () => {
      const api = await importDeviceApi();
      const stats = { total: 10, online: 4, offline: 3, connecting: 1, degraded: 1, error: 1, totalTags: 42 };
      mockGet.mockResolvedValueOnce(ok(stats));

      const result = await api.getDeviceStats('p1');

      expect(mockGet).toHaveBeenCalledWith('/projects/p1/devices/stats');
      expect(result.data).toEqual(stats);
    });

    it('passes enabled and dataType filters to listTagsByDevice', async () => {
      const api = await importDeviceApi();
      mockGet.mockResolvedValueOnce(ok({ list: [], total: 0 }));

      await api.listTagsByDevice('p1', 'd1', {
        page: 1,
        pageSize: 20,
        keyword: 'temp',
        dataType: 'float',
        enabled: false,
      });

      expect(mockGet).toHaveBeenCalledWith('/projects/p1/devices/d1/tags', {
        params: { page: 1, pageSize: 20, keyword: 'temp', dataType: 'float', enabled: false },
      });
    });
  });

  describe('diagnostics and ping', () => {
    it('posts diagnostic with no body and unwraps circuit-breaker details', async () => {
      const api = await importDeviceApi();
      const diagnostic = {
        status: 'degraded',
        circuitBreaker: 'half-open',
        consecutiveFailures: 3,
        retryCount: 1,
        errorDetail: 'timeout',
      };
      mockPost.mockResolvedValueOnce(ok(diagnostic));

      const result = await api.diagnostic('p1', 'd1');

      expect(mockPost).toHaveBeenCalledWith('/projects/p1/devices/d1/diagnostic');
      expect(result.data.status).toBe('degraded');
      expect((result.data as any).circuitBreaker).toBe('half-open');
    });

    it('sends host and optional port as query params for device and direct ping', async () => {
      const api = await importDeviceApi();
      mockPost.mockResolvedValue(ok({ success: true, latency: 12 }));

      await api.ping('p1', 'd1', '192.168.1.10');
      expect(mockPost).toHaveBeenCalledWith('/projects/p1/devices/d1/ping', null, {
        params: { host: '192.168.1.10', port: undefined },
      });

      await api.ping('p1', 'd1', '192.168.1.10', 502);
      expect(mockPost.mock.calls[1][2]).toEqual({ params: { host: '192.168.1.10', port: 502 } });

      await api.pingDevice('192.168.1.10', 502);
      expect(mockPost.mock.calls[2][0]).toBe('/devices/ping');
      expect(mockPost.mock.calls[2][1]).toEqual({ host: '192.168.1.10', port: 502 });
    });

    it('propagates diagnostic and ping failures', async () => {
      const api = await importDeviceApi();
      mockPost.mockRejectedValueOnce(new Error('Device unreachable'));
      await expect(api.diagnostic('p1', 'd1')).rejects.toThrow('Device unreachable');

      mockPost.mockRejectedValueOnce(new Error('Ping timeout'));
      await expect(api.pingDevice('10.0.0.1')).rejects.toThrow('Ping timeout');
    });
  });

  describe('template apply and sync', () => {
    it('posts applyTemplate and syncTemplate to the expected paths', async () => {
      const api = await importDeviceApi();
      mockPost.mockResolvedValue(ok({ created: 2, skipped: 1, errors: [] }));

      const apply = await api.applyTemplate('p1', 'd1', 'tpl-1');
      expect(mockPost.mock.calls[0][0]).toBe('/projects/p1/devices/d1/templates/tpl-1/apply');
      expect((apply.data as any).created).toBe(2);

      const sync = await api.syncTemplate('p1', 'd1', 'tpl-1');
      expect(mockPost.mock.calls[1][0]).toBe('/projects/p1/devices/d1/templates/tpl-1/sync');
      expect((sync.data as any).skipped).toBe(1);
    });

    it('propagates template apply errors with partial failure details', async () => {
      const api = await importDeviceApi();
      mockPost.mockRejectedValueOnce({ response: { data: { message: 'Tag address invalid' } } });
      await expect(api.applyTemplate('p1', 'd1', 'tpl-1')).rejects.toMatchObject({
        response: { data: { message: 'Tag address invalid' } },
      });
    });
  });

  describe('control logs and value writes', () => {
    it('passes all single-device control-log filters including success=false', async () => {
      const api = await importDeviceApi();
      mockGet.mockResolvedValueOnce(ok({ list: [], total: 0 }));

      await api.queryControlLogs('p1', 'd1', {
        page: 1,
        pageSize: 20,
        keyword: 'start',
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        success: false,
      });

      expect(mockGet).toHaveBeenCalledWith('/projects/p1/devices/d1/control-logs', {
        params: {
          page: 1,
          pageSize: 20,
          keyword: 'start',
          startDate: '2026-01-01',
          endDate: '2026-01-31',
          success: false,
        },
      });
    });

    it('supports project-level control logs with deviceName filter and undefined params', async () => {
      const api = await importDeviceApi();
      mockGet.mockResolvedValue(ok({ list: [], total: 0 }));

      await api.queryProjectControlLogs('p1', { page: 2, pageSize: 5, deviceName: 'pump-1' });
      expect(mockGet).toHaveBeenCalledWith('/projects/p1/devices/control-logs', {
        params: { page: 2, pageSize: 5, deviceName: 'pump-1' },
      });

      await api.queryProjectControlLogs('p1');
      expect(mockGet.mock.calls[1][1]).toEqual({ params: undefined });
    });

    it('sends reason in controlWriteTag body and rejects write failures', async () => {
      const api = await importDeviceApi();
      mockPost.mockResolvedValueOnce(ok({ success: true }));
      await api.controlWriteTag('p1', 'd1', 'tag-1', { value: 42, reason: 'manual override' });
      expect(mockPost).toHaveBeenCalledWith('/projects/p1/devices/d1/tags/tag-1/write', {
        value: 42,
        reason: 'manual override',
      });

      mockPost.mockRejectedValueOnce(new Error('Write forbidden'));
      await expect(api.controlWriteTag('p1', 'd1', 'tag-1', { value: 1 })).rejects.toThrow('Write forbidden');
    });

    it('moves a device to the ungrouped bucket using an explicit null targetGroupId', async () => {
      const api = await importDeviceApi();
      mockPost.mockResolvedValueOnce(ok({ deviceId: 'd1' }));

      await api.moveDevice('p1', 'd1', null);

      expect(mockPost).toHaveBeenCalledWith('/projects/p1/devices/d1/move', { targetGroupId: null });
    });
  });
});
