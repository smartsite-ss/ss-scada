// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('@nestjs/swagger', () => {
  const deco = (): any => (target: any, _key?: string, descriptor?: any) => descriptor ?? target;
  return {
    ApiTags: () => deco(),
    ApiBearerAuth: () => deco(),
    ApiOperation: () => deco(),
    ApiQuery: () => deco(),
  };
});

jest.mock('@ss-node/ss-core', () => ({
  JwtAuthGuard: class {},
}));

// Keep the service module lightweight; only the controller behavior is under test.
jest.mock('../../statistics/alarm-statistics.service', () => ({
  AlarmStatisticsService: class {},
}));

import { AlarmStatisticsController } from '../alarm-statistics.controller';

describe('AlarmStatisticsController', () => {
  let controller: AlarmStatisticsController;
  let mockService: any;

  beforeEach(() => {
    mockService = {
      getStatisticsByLevel: jest.fn(),
      getStatisticsByDevice: jest.fn(),
      getStatisticsByTime: jest.fn(),
      getTrendAnalysis: jest.fn(),
      getTopAlarms: jest.fn(),
      getResponseTimeStats: jest.fn(),
      getAlarmSummary: jest.fn(),
    };
    controller = new AlarmStatisticsController(mockService);
  });

  it('forwards optional date filters to getStatisticsByLevel', async () => {
    mockService.getStatisticsByLevel.mockResolvedValue([]);
    await expect(controller.getByLevel('proj-1', '2026-01-01', '2026-01-31')).resolves.toEqual([]);
    expect(mockService.getStatisticsByLevel).toHaveBeenCalledWith(
      'proj-1',
      '2026-01-01',
      '2026-01-31',
    );
  });

  it('passes undefined project and dates through for global statistics', async () => {
    mockService.getStatisticsByLevel.mockResolvedValue([{ level: 'critical', count: 1 }]);
    await controller.getByLevel(undefined, undefined, undefined);
    expect(mockService.getStatisticsByLevel).toHaveBeenCalledWith(undefined, undefined, undefined);
  });

  it('forwards deviceId and filters to getStatisticsByDevice', async () => {
    mockService.getStatisticsByDevice.mockResolvedValue({ deviceId: 'dev-1', total: 0 });
    await expect(
      controller.getByDevice('dev-1', 'proj-1', '2026-01-01', '2026-01-02'),
    ).resolves.toEqual({ deviceId: 'dev-1', total: 0 });
    expect(mockService.getStatisticsByDevice).toHaveBeenCalledWith(
      'dev-1',
      'proj-1',
      '2026-01-01',
      '2026-01-02',
    );
  });

  it('forwards interval when querying time series', async () => {
    mockService.getStatisticsByTime.mockResolvedValue([]);
    await controller.getByTime('proj-1', 'start', 'end', 'hourly');
    expect(mockService.getStatisticsByTime).toHaveBeenCalledWith('proj-1', 'start', 'end', 'hourly');

    await controller.getByTime(undefined, undefined, undefined, undefined);
    expect(mockService.getStatisticsByTime).toHaveBeenLastCalledWith(
      undefined,
      undefined,
      undefined,
      undefined,
    );
  });

  it('forwards required trend dates and optional projectId', async () => {
    mockService.getTrendAnalysis.mockResolvedValue({ points: [] });
    await controller.getTrend('2026-01-01', '2026-01-31', 'proj-1');
    expect(mockService.getTrendAnalysis).toHaveBeenCalledWith('2026-01-01', '2026-01-31', 'proj-1');
  });

  describe('getTopAlarms limit parsing', () => {
    it('defaults to 10 when limit is omitted', () => {
      controller.getTopAlarms('proj-1', undefined, undefined, undefined);
      expect(mockService.getTopAlarms).toHaveBeenCalledWith(10, 'proj-1', undefined, undefined);
    });

    it('parses a numeric string limit', () => {
      controller.getTopAlarms('proj-1', '25', 'a', 'b');
      expect(mockService.getTopAlarms).toHaveBeenCalledWith(25, 'proj-1', 'a', 'b');
    });

    it('forwards zero when limit="0" is explicitly provided', () => {
      controller.getTopAlarms(undefined, '0', undefined, undefined);
      expect(mockService.getTopAlarms).toHaveBeenCalledWith(0, undefined, undefined, undefined);
    });

    it('parses leading numeric prefixes like parseInt', () => {
      controller.getTopAlarms(undefined, '7abc', undefined, undefined);
      expect(mockService.getTopAlarms).toHaveBeenCalledWith(7, undefined, undefined, undefined);
    });

    it('passes NaN for non-numeric strings rather than silently defaulting', () => {
      controller.getTopAlarms(undefined, 'abc', undefined, undefined);
      const limit = mockService.getTopAlarms.mock.calls[0][0];
      expect(Number.isNaN(limit)).toBe(true);
    });
  });

  it('forwards filters to getResponseTimeStats', async () => {
    mockService.getResponseTimeStats.mockResolvedValue({ avgMs: 100 });
    await expect(controller.getResponseTime('proj-1', 's', 'e')).resolves.toEqual({ avgMs: 100 });
    expect(mockService.getResponseTimeStats).toHaveBeenCalledWith('proj-1', 's', 'e');
  });

  it('forwards projectId and dates to getAlarmSummary', async () => {
    mockService.getAlarmSummary.mockResolvedValue({ total: 5 });
    await expect(controller.getSummary('proj-1', 's', 'e')).resolves.toEqual({ total: 5 });
    expect(mockService.getAlarmSummary).toHaveBeenCalledWith('proj-1', 's', 'e');
  });

  it('propagates service failures from any endpoint', async () => {
    mockService.getStatisticsByDevice.mockRejectedValue(new Error('query failed'));
    await expect(controller.getByDevice('dev-1')).rejects.toThrow('query failed');
    mockService.getAlarmSummary.mockRejectedValue(new Error('summary failed'));
    await expect(controller.getSummary('proj-1')).rejects.toThrow('summary failed');
  });
});
