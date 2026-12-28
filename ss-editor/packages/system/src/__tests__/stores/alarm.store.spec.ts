// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useAlarmStore } from '../../stores/alarm.store';

vi.mock('../../api/modules/alarm.api', () => ({
  alarmApi: {
    getRules: vi.fn(),
    getRecords: vi.fn(),
    acknowledge: vi.fn(),
    clear: vi.fn(),
    shelve: vi.fn(),
    getStatistics: vi.fn(),
    getTrends: vi.fn(),
    getTopRules: vi.fn(),
    getSuppressionRules: vi.fn(),
    addSuppressionRule: vi.fn(),
    getEscalationRules: vi.fn(),
    exportReport: vi.fn(),
    batchAcknowledge: vi.fn(),
    batchClear: vi.fn(),
    getStatsByDevice: vi.fn(),
    getStatsByTag: vi.fn(),
  },
}));

const mockRecord = (id: string, status: string) => ({
  id,
  ruleName: 'High Temp',
  deviceName: 'Device 1',
  severity: 'critical' as const,
  status,
  value: 100,
  threshold: 80,
  triggeredAt: '2024-01-01T00:00:00Z',
});

describe('useAlarmStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  describe('initial state', () => {
    it('should have empty rules and records', () => {
      const store = useAlarmStore();
      expect(store.rules).toEqual([]);
      expect(store.records).toEqual([]);
    });

    it('should have null statistics', () => {
      const store = useAlarmStore();
      expect(store.statistics).toBeNull();
    });

    it('should have loading as false', () => {
      const store = useAlarmStore();
      expect(store.loading).toBe(false);
    });

    it('should have activeCount as 0', () => {
      const store = useAlarmStore();
      expect(store.activeCount).toBe(0);
    });
  });

  describe('fetchRules', () => {
    it('should populate rules', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      const rules = [{ id: 'r1', name: 'High Temp', enabled: true, projectId: 'proj-1' }];
      (alarmApi.getRules as any).mockResolvedValueOnce({ data: rules });

      const store = useAlarmStore();
      await store.fetchRules('proj-1');

      expect(store.rules).toHaveLength(1);
      expect(store.rules[0].name).toBe('High Temp');
    });

    it('should handle error', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      (alarmApi.getRules as any).mockRejectedValueOnce(new Error('Failed'));

      const store = useAlarmStore();
      await store.fetchRules('proj-1');

      expect(store.error).toBeTruthy();
      expect(store.loading).toBe(false);
    });
  });

  describe('fetchRecords', () => {
    it('should populate records and calculate activeCount', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      const records = [
        mockRecord('a1', 'active'),
        mockRecord('a2', 'active'),
        mockRecord('a3', 'cleared'),
      ];
      (alarmApi.getRecords as any).mockResolvedValueOnce({ data: records });

      const store = useAlarmStore();
      await store.fetchRecords('proj-1');

      expect(store.records).toHaveLength(3);
      expect(store.activeCount).toBe(2);
    });
  });

  describe('acknowledgeAlarm', () => {
    it('should update record after acknowledge', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      const records = [mockRecord('a1', 'active')];
      (alarmApi.getRecords as any).mockResolvedValueOnce({ data: records });
      const acknowledged = { ...records[0], status: 'acknowledged' };
      (alarmApi.acknowledge as any).mockResolvedValueOnce({ data: acknowledged });

      const store = useAlarmStore();
      await store.fetchRecords('proj-1');
      await store.acknowledgeAlarm('proj-1', 'a1');

      expect(store.records[0].status).toBe('acknowledged');
    });
  });

  describe('clearAlarm', () => {
    it('should update record after clear', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      const records = [mockRecord('a1', 'active')];
      (alarmApi.getRecords as any).mockResolvedValueOnce({ data: records });
      const cleared = { ...records[0], status: 'cleared' };
      (alarmApi.clear as any).mockResolvedValueOnce({ data: cleared });

      const store = useAlarmStore();
      await store.fetchRecords('proj-1');
      await store.clearAlarm('proj-1', 'a1');

      expect(store.records[0].status).toBe('cleared');
    });
  });

  describe('shelveAlarm', () => {
    it('should update record after shelve', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      const records = [mockRecord('a1', 'active')];
      (alarmApi.getRecords as any).mockResolvedValueOnce({ data: records });
      const shelved = { ...records[0], status: 'shelved' };
      (alarmApi.shelve as any).mockResolvedValueOnce({ data: shelved });

      const store = useAlarmStore();
      await store.fetchRecords('proj-1');
      await store.shelveAlarm('proj-1', 'a1', 'Maintenance');

      expect(store.records[0].status).toBe('shelved');
    });
  });

  describe('fetchStatistics', () => {
    it('should populate statistics', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      const stats = { total: 100, active: 5, acknowledged: 90, cleared: 5 };
      (alarmApi.getStatistics as any).mockResolvedValueOnce({ data: stats });

      const store = useAlarmStore();
      await store.fetchStatistics('proj-1');

      expect(store.statistics).toEqual(stats);
    });

    it('should handle error', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      (alarmApi.getStatistics as any).mockRejectedValueOnce(new Error('Failed'));

      const store = useAlarmStore();
      await store.fetchStatistics('proj-1');

      expect(store.error).toBeTruthy();
    });
  });

  describe('fetchTrends', () => {
    it('should populate trends', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      const trends = [{ date: '2024-01-01', count: 10 }];
      (alarmApi.getTrends as any).mockResolvedValueOnce({ data: trends });

      const store = useAlarmStore();
      await store.fetchTrends('proj-1', 7);

      expect(store.trends).toHaveLength(1);
    });
  });

  describe('clearError', () => {
    it('should clear error state', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      (alarmApi.getRules as any).mockRejectedValueOnce(new Error('Failed'));

      const store = useAlarmStore();
      await store.fetchRules('proj-1');
      expect(store.error).toBeTruthy();

      store.clearError();
      expect(store.error).toBeNull();
    });
  });

  describe('P2 realtime alarm and batch operation branches', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('computes realtimeCount from isActive rather than status', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      (alarmApi.getRecords as any).mockResolvedValueOnce({
        data: [
          { ...mockRecord('r1', 'active'), isActive: true },
          { ...mockRecord('r2', 'acknowledged'), isActive: true },
          { ...mockRecord('r3', 'shelved'), isActive: true },
          { ...mockRecord('r4', 'cleared'), isActive: false },
          { ...mockRecord('r5', 'active'), isActive: false },
        ],
      });

      const store = useAlarmStore();
      await store.fetchRecords('proj-1', { isActive: true });

      expect(alarmApi.getRecords).toHaveBeenCalledWith('proj-1', { isActive: true });
      expect(store.realtimeCount).toBe(3);
      expect(store.activeCount).toBe(2);
    });

    it('forwards isActive filter and clears records on empty response', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      (alarmApi.getRecords as any).mockResolvedValueOnce({ data: [] });

      const store = useAlarmStore();
      await store.fetchRecords('proj-1', { isActive: true, level: 'critical' });

      expect(store.records).toEqual([]);
      expect(store.realtimeCount).toBe(0);
      expect(store.activeCount).toBe(0);
    });

    it('batch acknowledges and clears only matching records', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      (alarmApi.getRecords as any).mockResolvedValueOnce({
        data: [
          { ...mockRecord('r1', 'active'), isActive: true },
          { ...mockRecord('r2', 'active'), isActive: true },
          { ...mockRecord('r3', 'active'), isActive: true },
        ],
      });
      (alarmApi.batchAcknowledge as any).mockResolvedValueOnce({ data: 1 });
      (alarmApi.batchClear as any).mockResolvedValueOnce({ data: 1 });

      const store = useAlarmStore();
      await store.fetchRecords('proj-1');
      await store.batchAcknowledgeAlarms('proj-1', ['r1', 'missing']);
      expect(store.records[0].status).toBe('acknowledged');
      expect(store.records[1].status).toBe('active');

      await store.batchClearAlarms('proj-1', ['r2']);
      expect(store.records[1].status).toBe('cleared');
      expect(store.records[2].status).toBe('active');
    });

    it('propagates batch operation errors and sets error message', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      (alarmApi.batchAcknowledge as any).mockRejectedValueOnce({ response: { data: { message: 'Forbidden' } } });

      const store = useAlarmStore();
      await expect(store.batchAcknowledgeAlarms('proj-1', ['r1'])).rejects.toBeTruthy();
      expect(store.error).toBe('Forbidden');
    });

    it('does not mutate records when acknowledging an unknown record id', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      (alarmApi.getRecords as any).mockResolvedValueOnce({ data: [mockRecord('r1', 'active')] });
      (alarmApi.acknowledge as any).mockResolvedValueOnce({ data: mockRecord('unknown', 'acknowledged') });

      const store = useAlarmStore();
      await store.fetchRecords('proj-1');
      await store.acknowledgeAlarm('proj-1', 'unknown');

      expect(store.records).toHaveLength(1);
      expect(store.records[0].status).toBe('active');
    });

    it('loads device and tag statistics with empty-array fallback', async () => {
      const { alarmApi } = await import('../../api/modules/alarm.api');
      (alarmApi.getStatsByDevice as any).mockResolvedValueOnce({ data: [{ deviceId: 'd1', count: 2 }] });
      (alarmApi.getStatsByTag as any).mockResolvedValueOnce({ data: [] });

      const store = useAlarmStore();
      await store.fetchStatsByDevice('proj-1');
      await store.fetchStatsByTag('proj-1');

      expect(store.statsByDevice).toHaveLength(1);
      expect(store.statsByTag).toEqual([]);
    });
  });
});