// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AxiosInstance } from 'axios';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPut = vi.fn();
const mockDelete = vi.fn();

const mockClient = {
  get: mockGet,
  post: mockPost,
  put: mockPut,
  delete: mockDelete,
} as unknown as AxiosInstance;

vi.mock('../../client', () => ({ default: mockClient }));

async function importPluginApi() {
  const mod = await import('../plugin.api');
  return mod.pluginApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('pluginApi P2 list, detail, monitor and config branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('plugin list /system/plugins', () => {
    it('omits filter params when none are supplied', async () => {
      const api = await importPluginApi();
      mockGet.mockResolvedValueOnce(ok([]));

      await api.list();

      expect(mockGet).toHaveBeenCalledWith('/plugins', { params: undefined });
    });

    it('forwards status and category filters together', async () => {
      const api = await importPluginApi();
      mockGet.mockResolvedValueOnce(ok([{ protocol: 'modbus-tcp' }]));

      const result = await api.list({ status: 'active', category: 'industrial' });

      expect(mockGet).toHaveBeenCalledWith('/plugins', {
        params: { status: 'active', category: 'industrial' },
      });
      expect(result.data).toHaveLength(1);
    });

    it('supports discover, health, activate, deactivate, update, rollback and restart', async () => {
      const api = await importPluginApi();
      mockPost.mockResolvedValue(ok({ protocol: 'modbus-tcp' }));
      mockGet.mockResolvedValue(ok({ healthy: true }));

      await api.discover();
      expect(mockPost.mock.calls[0][0]).toBe('/plugins/discover');

      await api.activate('modbus-tcp');
      expect(mockPost.mock.calls[1][0]).toBe('/plugins/modbus-tcp/activate');

      await api.deactivate('modbus-tcp');
      expect(mockPost.mock.calls[2][0]).toBe('/plugins/modbus-tcp/deactivate');

      await api.update('modbus-tcp');
      expect(mockPost.mock.calls[3][0]).toBe('/plugins/modbus-tcp/update');

      await api.rollback('modbus-tcp');
      expect(mockPost.mock.calls[4][0]).toBe('/plugins/modbus-tcp/rollback');

      await api.restartPlugin('modbus-tcp');
      expect(mockPost.mock.calls[5][0]).toBe('/plugins/modbus-tcp/restart');

      expect((await api.health()).data.healthy).toBe(true);
      expect(mockGet.mock.calls[0][0]).toBe('/plugins/health');
    });

    it('propagates activation and restart failures', async () => {
      const api = await importPluginApi();
      mockPost.mockRejectedValueOnce(new Error('Plugin dependency missing'));
      await expect(api.activate('opcua')).rejects.toThrow('Plugin dependency missing');

      mockPost.mockRejectedValueOnce(new Error('Restart timed out'));
      await expect(api.restartPlugin('opcua')).rejects.toThrow('Restart timed out');
    });
  });

  describe('plugin detail /system/plugins/:protocol', () => {
    it('retrieves detail, status, schema and check-update endpoints', async () => {
      const api = await importPluginApi();
      mockGet.mockResolvedValue(ok({ protocol: 's7', version: '1.0.0' }));

      await api.getByProtocol('s7');
      await api.getStatus('s7');
      await api.getSchema('s7');
      await api.checkUpdate('s7');

      expect(mockGet.mock.calls.map((c) => c[0])).toEqual([
        '/plugins/s7',
        '/plugins/s7/status',
        '/plugins/s7/schema',
        '/plugins/s7/check-update',
      ]);
    });

    it('reads and updates isolation mode runtime configuration', async () => {
      const api = await importPluginApi();
      mockGet.mockResolvedValueOnce(ok({ isolationMode: 'in-process' }));
      mockPut.mockResolvedValueOnce(ok({ isolationMode: 'worker-thread' }));

      expect((await api.getPluginConfig('s7')).data.isolationMode).toBe('in-process');
      expect((await api.updatePluginConfig('s7', { isolationMode: 'worker-thread' })).data.isolationMode)
        .toBe('worker-thread');
      expect(mockPut).toHaveBeenCalledWith('/plugins/s7/config', { isolationMode: 'worker-thread' });
    });

    it('validates channel config and surfaces validation errors', async () => {
      const api = await importPluginApi();
      mockPost.mockResolvedValueOnce(ok({ valid: false, errors: [{ field: 'host', message: 'required' }] }));

      const result = await api.validateChannelConfig('modbus-tcp', { port: 502 });

      expect(mockPost).toHaveBeenCalledWith('/plugins/modbus-tcp/validate', { port: 502 });
      expect((result.data as any).valid).toBe(false);
      expect((result.data as any).errors[0].field).toBe('host');
    });

    it('returns active devices and device statistics across plugins', async () => {
      const api = await importPluginApi();
      mockGet.mockResolvedValueOnce(ok({ devices: [] }));
      mockGet.mockResolvedValueOnce(ok({ 'modbus-tcp': { online: 2, offline: 1 } }));

      expect((await api.getActiveDevices('modbus-tcp')).data).toEqual({ devices: [] });
      expect((await api.getDeviceStats()).data['modbus-tcp']).toEqual({ online: 2, offline: 1 });
      expect(mockGet.mock.calls.map((c) => c[0])).toEqual([
        '/plugins/modbus-tcp/active-devices',
        '/plugins/device-stats',
      ]);
    });
  });

  describe('plugin monitor /system/plugins/:protocol/monitor', () => {
    it('returns memory/CPU and dual-tab collection logs', async () => {
      const api = await importPluginApi();
      const monitor = {
        memoryMb: 64,
        cpuPercent: 3.5,
        uptimeSeconds: 3600,
        totalReads: 1200,
        totalErrors: 2,
        avgResponseMs: 12,
        mainLogs: [{ level: 'info', message: 'plugin started' }],
        dataLogs: [{ level: 'debug', message: 'read 40001' }],
      };
      mockGet.mockResolvedValueOnce(ok(monitor));

      const result = await api.getMonitor('modbus-tcp');

      expect(mockGet).toHaveBeenCalledWith('/plugins/modbus-tcp/monitor');
      expect(result.data).toEqual(monitor);
    });

    it('handles empty log lists and clears monitor logs', async () => {
      const api = await importPluginApi();
      mockGet.mockResolvedValueOnce(ok({ mainLogs: [], dataLogs: [] }));
      mockDelete.mockResolvedValueOnce(ok({ cleared: true }));

      const result = await api.getMonitor('virtual');
      expect((result.data as any).mainLogs).toEqual([]);
      expect((result.data as any).dataLogs).toEqual([]);

      expect((await api.clearMonitorLogs('virtual')).data).toEqual({ cleared: true });
      expect(mockDelete).toHaveBeenCalledWith('/plugins/virtual/monitor/logs');
    });

    it('propagates monitor fetch and log-clear failures', async () => {
      const api = await importPluginApi();
      mockGet.mockRejectedValueOnce(new Error('Plugin not found'));
      await expect(api.getMonitor('unknown')).rejects.toThrow('Plugin not found');

      mockDelete.mockRejectedValueOnce(new Error('Permission denied'));
      await expect(api.clearMonitorLogs('modbus-tcp')).rejects.toThrow('Permission denied');
    });
  });
});
