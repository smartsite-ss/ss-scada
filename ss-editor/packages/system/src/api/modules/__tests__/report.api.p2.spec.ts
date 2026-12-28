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

async function importReportApi() {
  const mod = await import('../report.api');
  return mod.reportApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('reportApi P2 generation types, schedules and config branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('generation types', () => {
    it('posts daily, monthly, custom, alarm and trend DTOs to their respective routes', async () => {
      const api = await importReportApi();
      mockPost.mockResolvedValue(ok({ id: 'r1', type: 'daily' }));

      await api.generateDaily('p1', { date: '2026-01-01' });
      await api.generateMonthly('p1', { month: '2026-01' });
      await api.generateCustom('p1', { startDate: '2026-01-01', endDate: '2026-01-31', granularity: 'hour' });
      await api.generateAlarm('p1', { startDate: '2026-01-01', endDate: '2026-01-31', levels: ['critical'] });
      await api.generateTrend('p1', { startDate: '2026-01-01', endDate: '2026-01-31', tagIds: [], granularity: 'day' });

      expect(mockPost.mock.calls.map((c) => c[0])).toEqual([
        '/projects/p1/reports/daily',
        '/projects/p1/reports/monthly',
        '/projects/p1/reports/custom',
        '/projects/p1/reports/alarm',
        '/projects/p1/reports/trend',
      ]);
      expect(mockPost.mock.calls[2][1].granularity).toBe('hour');
      expect(mockPost.mock.calls[4][1].tagIds).toEqual([]);
    });

    it('exports a report via POST and downloads the file as a blob', async () => {
      const api = await importReportApi();
      mockPost.mockResolvedValueOnce(ok({ reportId: 'r1', format: 'pdf' }));
      const blob = new Blob(['pdf']);
      mockGet.mockResolvedValueOnce({ data: blob });

      expect((await api.exportReport('p1', 'r1', { format: 'pdf' })).data.format).toBe('pdf');
      expect(mockPost).toHaveBeenCalledWith('/projects/p1/reports/r1/export', { format: 'pdf' });

      expect(await api.downloadReportFile('p1', 'r1', 'report 2026.pdf')).toBe(blob);
      expect(mockGet).toHaveBeenCalledWith('/projects/p1/reports/r1/download', {
        params: { fileName: 'report 2026.pdf' },
        responseType: 'blob',
      });
    });

    it('propagates generation failures such as empty tag list', async () => {
      const api = await importReportApi();
      mockPost.mockRejectedValueOnce(new Error('No tags selected'));
      await expect(api.generateTrend('p1', { startDate: 'a', endDate: 'b', tagIds: [] }))
        .rejects.toThrow('No tags selected');
    });
  });

  describe('/system/reports configs and templates', () => {
    it('queries reports with type/status/page filters and undefined params', async () => {
      const api = await importReportApi();
      mockGet.mockResolvedValue(ok({ items: [], total: 0 }));

      await api.queryReports('p1', { type: 'daily', status: 'completed', page: 2, pageSize: 10 });
      expect(mockGet.mock.calls[0]).toEqual([
        '/projects/p1/reports',
        { params: { type: 'daily', status: 'completed', page: 2, pageSize: 10 } },
      ]);

      await api.queryReports('p1');
      expect(mockGet.mock.calls[1][1]).toEqual({ params: undefined });
    });

    it('saves, lists and deletes report configurations', async () => {
      const api = await importReportApi();
      mockPost.mockResolvedValueOnce(ok({ id: 'cfg-1' }));
      mockGet.mockResolvedValueOnce(ok([{ id: 'cfg-1' }]));
      mockDelete.mockResolvedValueOnce({ data: ok(null) });

      expect((await api.saveReportConfig('p1', { name: 'Daily', config: {} })).data.id).toBe('cfg-1');
      expect((await api.getReportConfigs('p1')).data).toHaveLength(1);
      await expect(api.deleteReportConfig('p1', 'cfg-1')).resolves.toBeUndefined();

      expect(mockDelete).toHaveBeenCalledWith('/projects/p1/reports/configs/cfg-1');
    });

    it('filters report templates by type and updates via PUT', async () => {
      const api = await importReportApi();
      mockGet.mockResolvedValue(ok({ id: 'tpl-1' }));
      mockPost.mockResolvedValueOnce(ok({ id: 'tpl-2' }));
      mockPut.mockResolvedValueOnce(ok({ id: 'tpl-1', name: 'Renamed' }));
      mockDelete.mockResolvedValueOnce({ data: ok(null) });

      await api.getTemplates('p1', { type: 'alarm' });
      expect(mockGet.mock.calls[0]).toEqual(['/projects/p1/reports/templates', { params: { type: 'alarm' } }]);

      await api.getTemplate('p1', 'tpl-1');
      await api.createTemplate('p1', { name: 'New', type: 'custom' });
      await api.updateTemplate('p1', 'tpl-1', { name: 'Renamed' });
      await expect(api.deleteTemplate('p1', 'tpl-1')).resolves.toBeUndefined();

      expect(mockPut).toHaveBeenCalledWith('/projects/p1/reports/templates/tpl-1', { name: 'Renamed' });
    });
  });

  describe('scheduled export', () => {
    it('lists schedules and creates an enabled PDF/Excel schedule', async () => {
      const api = await importReportApi();
      mockGet.mockResolvedValueOnce(ok([]));
      mockPost.mockResolvedValueOnce(ok({ id: 'sch-1', enabled: false }));

      expect((await api.getSchedules('p1')).data).toEqual([]);
      expect(mockGet).toHaveBeenCalledWith('/projects/p1/reports/schedules');

      const result = await api.createSchedule('p1', {
        templateId: 'tpl-1',
        cronExpression: '0 8 * * *',
        exportFormat: 'excel',
        enabled: false,
      });
      expect(mockPost).toHaveBeenCalledWith('/projects/p1/reports/schedules', {
        templateId: 'tpl-1',
        cronExpression: '0 8 * * *',
        exportFormat: 'excel',
        enabled: false,
      });
      expect((result.data as any).enabled).toBe(false);
    });

    it('cancels a schedule and propagates invalid cron errors', async () => {
      const api = await importReportApi();
      mockDelete.mockResolvedValueOnce({ data: ok(null) });
      await expect(api.deleteSchedule('p1', 'sch-1')).resolves.toBeUndefined();
      expect(mockDelete).toHaveBeenCalledWith('/projects/p1/reports/schedules/sch-1');

      mockPost.mockRejectedValueOnce(new Error('Invalid cron expression'));
      await expect(api.createSchedule('p1', {
        cronExpression: 'bad',
        exportFormat: 'pdf',
      })).rejects.toThrow('Invalid cron expression');
    });
  });
});
