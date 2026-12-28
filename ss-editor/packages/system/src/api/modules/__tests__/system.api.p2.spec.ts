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

async function importSystemApi() {
  const mod = await import('../system.api');
  return mod.systemApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('systemApi P2 info, operation/error/app logs and config branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('system info /system/info and health', () => {
    it('returns version, runtime and license info', async () => {
      const api = await importSystemApi();
      const info = { frontendVersion: '1.0.0', backendVersion: '1.0.0', nodeVersion: 'v22.0.0', platform: 'win32' };
      mockGet.mockResolvedValueOnce(ok(info));

      const result = await api.getInfo();

      expect(mockGet).toHaveBeenCalledWith('/system/info');
      expect(result.data).toEqual(info);
    });

    it('supports health, detailed health and disk-info endpoints', async () => {
      const api = await importSystemApi();
      mockGet.mockResolvedValue(ok({ status: 'ok' }));

      await api.getHealth();
      await api.getHealthDetails();
      await api.getDiskInfo();

      expect(mockGet.mock.calls.map((c) => c[0])).toEqual([
        '/system/health',
        '/health/detailed',
        '/health/disk-info',
      ]);
    });

    it('propagates system info errors', async () => {
      const api = await importSystemApi();
      mockGet.mockRejectedValueOnce(new Error('Backend unreachable'));
      await expect(api.getInfo()).rejects.toThrow('Backend unreachable');
    });
  });

  describe('operation logs /system/operation-logs', () => {
    it('passes all operation-log filters and undefined params', async () => {
      const api = await importSystemApi();
      mockGet.mockResolvedValue(ok({ items: [], total: 0, page: 1, pageSize: 20 }));

      await api.getOperationLogs({
        page: 1,
        pageSize: 20,
        action: 'POST',
        status: '500',
        username: 'admin',
        resource: '/projects',
        startTime: '2026-01-01',
        endTime: '2026-01-31',
      });
      expect(mockGet.mock.calls[0][1].params.status).toBe('500');
      expect(mockGet.mock.calls[0][1].params.resource).toBe('/projects');

      await api.getOperationLogs();
      expect(mockGet.mock.calls[1][1]).toEqual({ params: undefined });
    });

    it('uses zero-day boundary for expired cleanup and clears all logs', async () => {
      const api = await importSystemApi();
      mockDelete.mockResolvedValue(ok({ deleted: 0 }));

      expect((await api.cleanExpiredOperationLogs(0)).data.deleted).toBe(0);
      expect(mockDelete.mock.calls[0][0]).toBe('/system/operation-logs/expired?days=0');

      await api.cleanAllOperationLogs();
      expect(mockDelete.mock.calls[1][0]).toBe('/system/operation-logs/all');
    });
  });

  describe('error logs /system/error-logs', () => {
    it('passes level, module and date filters to getErrorLogs', async () => {
      const api = await importSystemApi();
      mockGet.mockResolvedValueOnce(ok({ data: [], total: 0, page: 1, pageSize: 20 }));

      await api.getErrorLogs({ level: 'error', module: 'collector', page: 1, pageSize: 20 });

      expect(mockGet).toHaveBeenCalledWith('/system/error-logs', {
        params: { level: 'error', module: 'collector', page: 1, pageSize: 20 },
      });
    });

    it('gets stats, deletes a single log and cleans up by day count', async () => {
      const api = await importSystemApi();
      mockGet.mockResolvedValueOnce(ok({ total: 2, byLevel: [], byModule: [], recentErrors: [] }));
      mockDelete.mockResolvedValue(ok({ ok: true, deleted: 1 }));

      expect((await api.getErrorStats()).data.total).toBe(2);
      expect((await api.deleteErrorLog('err-1')).data.ok).toBe(true);
      expect((await api.cleanupErrorLogs(0)).data.deleted).toBe(1);

      expect(mockDelete.mock.calls.map((c) => c[0])).toEqual([
        '/system/error-logs/err-1',
        '/system/error-logs/cleanup/0',
      ]);
    });
  });

  describe('application logs /system/app-logs', () => {
    it('passes keyword and line limit, lists log files and encodes download filename', async () => {
      const api = await importSystemApi();
      mockGet.mockResolvedValueOnce(ok([{ level: 'info', message: 'started' }]));
      mockGet.mockResolvedValueOnce(ok(['app.log', 'sub/err.log']));

      await api.getAppLogs({ level: 'warn', keyword: 'timeout', lines: 0 });
      expect(mockGet.mock.calls[0]).toEqual([
        '/system/logs',
        { params: { level: 'warn', keyword: 'timeout', lines: 0 } },
      ]);

      expect((await api.getLogFiles()).data).toEqual(['app.log', 'sub/err.log']);
      expect(api.getLogDownloadUrl('sub/err log.log')).toBe('/system/logs/download?filename=sub%2Ferr%20log.log');
    });
  });

  describe('configuration metadata and restart flags', () => {
    it('defaults writeEnv to false in updateConfigWithMeta and honours explicit true', async () => {
      const api = await importSystemApi();
      mockPatch.mockResolvedValue(ok({ key: 'k', hotReload: false }));

      await api.updateConfigWithMeta('k', 'v');
      expect(mockPatch.mock.calls[0]).toEqual(['/system/configs/k', {
        value: 'v',
        writeEnv: false,
        description: undefined,
      }]);

      await api.updateConfigWithMeta('k', 'v2', { writeEnv: true, description: 'note' });
      expect(mockPatch.mock.calls[1][1]).toEqual({ value: 'v2', writeEnv: true, description: 'note' });
    });

    it('exposes metadata, full config, restart-required list and restart status', async () => {
      const api = await importSystemApi();
      mockGet.mockResolvedValue(ok({ categories: {}, items: [] }));
      mockPost.mockResolvedValue(ok({ keys: [], count: 0 }));

      await api.getConfigMetadata();
      await api.getAllWithMeta();
      await api.getRestartRequired();
      await api.clearRestartRequired();
      await api.triggerRestart();
      await api.getRestartStatus();
      await api.clearRestartMarker();

      expect(mockGet.mock.calls.map((c) => c[0])).toEqual([
        '/system/configs/metadata',
        '/system/configs/full',
        '/system/configs/restart-required/list',
        '/system/restart/status',
      ]);
      expect(mockPost.mock.calls.map((c) => c[0])).toEqual([
        '/system/configs/restart-required/clear',
        '/system/restart',
        '/system/restart/clear-marker',
      ]);
    });

    it('verifies audit log hash chain and stats with optional date', async () => {
      const api = await importSystemApi();
      mockGet.mockResolvedValueOnce(ok({ valid: false, totalEntries: 10, brokenAtIndex: 4 }));
      mockGet.mockResolvedValueOnce(ok({ total: 10, chainValid: false }));

      expect((await api.verifyAuditChain('2026-01-01')).data.valid).toBe(false);
      expect(mockGet.mock.calls[0][1]).toEqual({ params: { date: '2026-01-01' } });
      expect((await api.getAuditStats()).data.chainValid).toBe(false);
      expect(mockGet.mock.calls[1][1]).toEqual({ params: { date: undefined } });
    });
  });
});
