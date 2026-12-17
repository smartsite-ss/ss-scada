// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

// ─────────────────────────────────────────────────────────────────────────────
// Mock decorators / guards so the controller class definition has no side effects
// ─────────────────────────────────────────────────────────────────────────────
jest.mock('@nestjs/swagger', () => {
  const noop = () => (target: any, key?: string, descriptor?: any) => descriptor ?? target;
  return {
    ApiTags: (..._tags: string[]) => noop(),
    ApiOperation: (_opts: any) => noop(),
    ApiBearerAuth: () => noop(),
  };
});

jest.mock('@ss-node/ss-core', () => ({
  JwtAuthGuard: class {},
  RolesGuard: class {},
  Roles:
    (..._roles: any[]) =>
    (target: any, key?: string, descriptor?: any) =>
      descriptor ?? target,
  UserRole: { ADMIN: 'admin', USER: 'user', VIEWER: 'viewer' },
}));

jest.mock('../timer-config.service', () => ({
  TimerConfigService: class {},
}));

import { TimerConfigController } from '../timer-config.controller';

describe('TimerConfigController', () => {
  let controller: TimerConfigController;
  let mockService: {
    getAll: jest.Mock;
    getById: jest.Mock;
    updateInterval: jest.Mock;
    resetInterval: jest.Mock;
  };

  const sampleEntry = {
    id: 'DEVICE_HEARTBEAT_CHECK_INTERVAL_MS',
    name: 'Device heartbeat',
    module: 'device',
    currentInterval: 5000,
    defaultInterval: 5000,
    description: 'Heartbeat check',
    runtimeUpdate: true,
  };

  beforeEach(() => {
    mockService = {
      getAll: jest.fn(),
      getById: jest.fn(),
      updateInterval: jest.fn(),
      resetInterval: jest.fn(),
    };
    controller = new TimerConfigController(mockService as any);
  });

  // ──────── findAll ────────
  it('TC-TIMER-001: findAll should delegate to service.getAll', () => {
    const entries = [sampleEntry];
    mockService.getAll.mockReturnValue(entries);

    const result = controller.findAll();

    expect(mockService.getAll).toHaveBeenCalledTimes(1);
    expect(result).toBe(entries);
  });

  it('TC-TIMER-002: findAll should return an empty array when service returns empty', () => {
    mockService.getAll.mockReturnValue([]);

    expect(controller.findAll()).toEqual([]);
  });

  // ──────── findOne ────────
  it('TC-TIMER-010: findOne should delegate to service.getById with the timer id', () => {
    mockService.getById.mockReturnValue(sampleEntry);

    const result = controller.findOne('DEVICE_HEARTBEAT_CHECK_INTERVAL_MS');

    expect(mockService.getById).toHaveBeenCalledWith('DEVICE_HEARTBEAT_CHECK_INTERVAL_MS');
    expect(result).toBe(sampleEntry);
  });

  it('TC-TIMER-011: findOne should throw an error when the timer does not exist', () => {
    mockService.getById.mockReturnValue(undefined);

    expect(() => controller.findOne('missing-timer')).toThrow('Timer "missing-timer" not found');
    expect(mockService.getById).toHaveBeenCalledWith('missing-timer');
  });

  it('TC-TIMER-012: findOne should propagate service errors', () => {
    mockService.getById.mockImplementation(() => {
      throw new Error('database failure');
    });

    expect(() => controller.findOne('any-timer')).toThrow('database failure');
  });

  // ──────── updateInterval ────────
  it('TC-TIMER-020: updateInterval should delegate timer id and interval to the service', async () => {
    const updated = { ...sampleEntry, currentInterval: 10000 };
    mockService.updateInterval.mockResolvedValue(updated);

    const result = await controller.updateInterval('timer-001', { interval: 10000 });

    expect(mockService.updateInterval).toHaveBeenCalledWith('timer-001', 10000);
    expect(result).toBe(updated);
  });

  it('TC-TIMER-021: updateInterval should propagate a rejected service promise', async () => {
    mockService.updateInterval.mockRejectedValue(new Error('update failed'));

    await expect(controller.updateInterval('timer-001', { interval: 0 })).rejects.toThrow(
      'update failed',
    );
  });

  // ──────── resetInterval ────────
  it('TC-TIMER-030: resetInterval should delegate the timer id to the service', async () => {
    mockService.resetInterval.mockResolvedValue(sampleEntry);

    const result = await controller.resetInterval('timer-001');

    expect(mockService.resetInterval).toHaveBeenCalledWith('timer-001');
    expect(result).toBe(sampleEntry);
  });

  it('TC-TIMER-031: resetInterval should propagate a rejected service promise', async () => {
    mockService.resetInterval.mockRejectedValue(new Error('reset failed'));

    await expect(controller.resetInterval('timer-001')).rejects.toThrow('reset failed');
  });
});
