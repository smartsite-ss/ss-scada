// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AxiosInstance } from 'axios';

const mockGet = vi.fn();
const mockPost = vi.fn();

const mockClient = {
  get: mockGet,
  post: mockPost,
} as unknown as AxiosInstance;

vi.mock('../../client', () => ({ default: mockClient }));

async function importAlarmApi() {
  const mod = await import('../alarm.api');
  return mod.alarmApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('alarmApi P2 realtime, rules and notification-channel branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('realtime alarms and record filters', () => {
    it('passes isActive and level/status filters to getRecords', async () => {
      const api = await importAlarmApi();
      mockGet.mockResolvedValueOnce(ok([]));

      await api.getRecords('p1', {
        limit: 50,
        level: 'critical',
        status: 'active',
        isActive: true,
        startDate: '2026-01-01',
        endDate: '2026-01-31',
      });

      expect(mockGet).toHaveBeenCalledWith('/projects/p1/alarms/records', {
        params: {
          limit: 50,
          level: 'critical',
          status: 'active',
          isActive: true,
          startDate: '2026-01-01',
          endDate: '2026-01-31',
        },
      });
    });

    it('omits params when getRecords is called without filters', async () => {
      const api = await importAlarmApi();
      mockGet.mockResolvedValueOnce(ok([]));
      await api.getRecords('p1');
      expect(mockGet).toHaveBeenCalledWith('/projects/p1/alarms/records', { params: undefined });
    });

    it('posts empty batch acknowledge and clear arrays without failing', async () => {
      const api = await importAlarmApi();
      mockPost.mockResolvedValue(ok(0));

      expect((await api.batchAcknowledge('p1', [])).data).toBe(0);
      expect((await api.batchClear('p1', [])).data).toBe(0);
      expect(mockPost.mock.calls[0]).toEqual(['/projects/p1/alarms/records/batch-acknowledge', { ids: [] }]);
      expect(mockPost.mock.calls[1]).toEqual(['/projects/p1/alarms/records/batch-clear', { ids: [] }]);
    });

    it('sends shelve reason and propagates acknowledgement errors', async () => {
      const api = await importAlarmApi();
      mockPost.mockResolvedValueOnce(ok({ id: 'a1' }));
      await api.shelve('p1', 'a1', 'maintenance window');
      expect(mockPost).toHaveBeenCalledWith('/projects/p1/alarms/records/a1/shelve', {
        reason: 'maintenance window',
      });

      mockPost.mockRejectedValueOnce(new Error('Alarm already cleared'));
      await expect(api.acknowledge('p1', 'a1')).rejects.toThrow('Alarm already cleared');
    });

    it('exports alarm report as blob with default json and explicit csv format', async () => {
      const api = await importAlarmApi();
      mockGet.mockResolvedValue({ data: new Blob(['data']) });

      await api.exportReport('p1');
      expect(mockGet.mock.calls[0]).toEqual([
        '/projects/p1/alarms/export',
        { params: { format: 'json' }, responseType: 'blob' },
      ]);

      await api.exportReport('p1', 'csv');
      expect(mockGet.mock.calls[1][1]).toEqual({ params: { format: 'csv' }, responseType: 'blob' });
    });

    it('defaults trends days to 7 and allows custom day ranges', async () => {
      const api = await importAlarmApi();
      mockGet.mockResolvedValue(ok([]));

      await api.getTrends('p1');
      expect(mockGet.mock.calls[0][1]).toEqual({ params: { days: 7 } });

      await api.getTrends('p1', 30);
      expect(mockGet.mock.calls[1][1]).toEqual({ params: { days: 30 } });
    });
  });

  describe('alarm rule entry (template variable rules)', () => {
    it('loads rules, suppression rules and escalation rules', async () => {
      const api = await importAlarmApi();
      mockGet.mockResolvedValue(ok([]));

      await api.getRules('p1');
      await api.getSuppressionRules('p1');
      await api.getEscalationRules('p1');

      expect(mockGet.mock.calls.map((c) => c[0])).toEqual([
        '/projects/p1/alarms/rules',
        '/projects/p1/alarms/suppression-rules',
        '/projects/p1/alarms/escalation-rules',
      ]);
    });

    it('posts partial suppression rule and propagates invalid rule errors', async () => {
      const api = await importAlarmApi();
      mockPost.mockResolvedValueOnce(ok({ id: 'sup-1' }));

      await api.addSuppressionRule('p1', { name: 'noise', enabled: true });
      expect(mockPost).toHaveBeenCalledWith('/projects/p1/alarms/suppression-rules', {
        name: 'noise',
        enabled: true,
      });

      mockPost.mockRejectedValueOnce(new Error('Invalid suppression window'));
      await expect(api.addSuppressionRule('p1', {})).rejects.toThrow('Invalid suppression window');
    });
  });

  describe('notification channel test API', () => {
    it('unwraps boolean, data.boolean and success.boolean responses', async () => {
      const api = await importAlarmApi();
      mockPost.mockResolvedValueOnce({ data: true });
      await expect(api.testNotificationChannel('sms', '13800000000')).resolves.toBe(true);

      mockPost.mockResolvedValueOnce({ data: { code: 200, data: false } });
      await expect(api.testNotificationChannel('tts', '13800000000')).resolves.toBe(false);

      mockPost.mockResolvedValueOnce({ data: { success: true } });
      await expect(api.testNotificationChannel('sms', '')).resolves.toBe(true);

      expect(mockPost.mock.calls[0]).toEqual([
        '/system/notification-channels/test',
        { type: 'sms', target: '13800000000' },
      ]);
    });

    it('returns false rather than throwing when the test request fails', async () => {
      const api = await importAlarmApi();
      mockPost.mockRejectedValueOnce(new Error('SMS gateway offline'));
      await expect(api.testNotificationChannel('sms', '13800000000')).resolves.toBe(false);
    });
  });

  describe('global statistics unwrapping', () => {
    it('unwraps wrapped payloads and tolerates bare arrays for statistics endpoints', async () => {
      const api = await importAlarmApi();
      mockGet.mockResolvedValueOnce(ok([{ level: 'high', count: 2 }]));
      mockGet.mockResolvedValueOnce({ data: [{ level: 'low', count: 1 }] });
      mockGet.mockResolvedValueOnce(ok({ total: 3 }));
      mockGet.mockResolvedValueOnce(ok([]));

      expect(await api.getByLevel('p1')).toEqual([{ level: 'high', count: 2 }]);
      expect(await api.getByTime(undefined, '2026-01-01', '2026-01-31', 'daily')).toEqual([
        { level: 'low', count: 1 },
      ]);
      expect((await api.getSummary('p1')).total).toBe(3);
      expect(await api.getTopAlarms(0, 'p1')).toEqual([]);

      expect(mockGet.mock.calls[1][1]).toEqual({
        params: { projectId: undefined, startDate: '2026-01-01', endDate: '2026-01-31', interval: 'daily' },
      });
    });

    it('encodes deviceId in getByDevice path', async () => {
      const api = await importAlarmApi();
      mockGet.mockResolvedValueOnce(ok({ total: 0 }));
      await api.getByDevice('dev-1', 'p1');
      expect(mockGet).toHaveBeenCalledWith('/alarms/statistics/by-device/dev-1', {
        params: { projectId: 'p1', startDate: undefined, endDate: undefined },
      });
    });
  });
});
