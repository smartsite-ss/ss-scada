// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { Logger } from '@nestjs/common';
import { DeviceDataService } from '../device-data.service';

function entry(value: any, quality = 'good') {
  return { value, quality, timestamp: new Date('2026-01-01T00:00:00Z'), extra: 'ignored' };
}

function makeRedis() {
  return {
    readDevice: jest.fn(),
    readDevices: jest.fn(),
    readAll: jest.fn(),
    write: jest.fn().mockResolvedValue(undefined),
  };
}

function makeRepo() {
  return {
    findOne: jest.fn(),
    find: jest.fn(),
  };
}

describe('DeviceDataService latest-value operations', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'debug').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('getDeviceLatestValues', () => {
    it('returns empty when projectId or Redis service is missing', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      const service = new DeviceDataService(repo as any, redis as any);

      await expect(service.getDeviceLatestValues('d1')).resolves.toEqual({});
      await expect(service.getDeviceLatestValues('d1', '')).resolves.toEqual({});
      expect(repo.findOne).not.toHaveBeenCalled();

      const noRedis = new DeviceDataService(repo as any, undefined);
      await expect(noRedis.getDeviceLatestValues('d1', 'p1')).resolves.toEqual({});
      expect(repo.findOne).not.toHaveBeenCalled();
    });

    it('returns empty when device is missing or has no deviceCode', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      const service = new DeviceDataService(repo as any, redis as any);

      repo.findOne.mockResolvedValue(null);
      await expect(service.getDeviceLatestValues('d1', 'p1')).resolves.toEqual({});

      repo.findOne.mockResolvedValue({ id: 'd1', deviceCode: '' });
      await expect(service.getDeviceLatestValues('d1', 'p1')).resolves.toEqual({});
      expect(redis.readDevice).not.toHaveBeenCalled();
    });

    it('maps Redis entries to tag value entries and strips extra fields', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      repo.findOne.mockResolvedValue({ id: 'd1', deviceCode: 'PLC-01' });
      redis.readDevice.mockResolvedValue({
        t1: entry(42),
        t2: entry('ERR', 'bad'),
      });
      const service = new DeviceDataService(repo as any, redis as any);

      const result = await service.getDeviceLatestValues('d1', 'p1');

      expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 'd1' } });
      expect(redis.readDevice).toHaveBeenCalledWith('p1', 'PLC-01');
      expect(result.t1).toEqual({
        value: 42,
        quality: 'good',
        timestamp: new Date('2026-01-01T00:00:00Z'),
      });
      expect(result.t1).not.toHaveProperty('extra');
      expect(result.t2.quality).toBe('bad');
    });

    it('swallows repository and Redis failures returning an empty map', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      const service = new DeviceDataService(repo as any, redis as any);

      repo.findOne.mockRejectedValue(new Error('db down'));
      await expect(service.getDeviceLatestValues('d1', 'p1')).resolves.toEqual({});

      repo.findOne.mockResolvedValue({ id: 'd1', deviceCode: 'PLC-01' });
      redis.readDevice.mockRejectedValue('redis broke');
      await expect(service.getDeviceLatestValues('d1', 'p1')).resolves.toEqual({});
    });
  });

  describe('getDevicesLatestValues', () => {
    it('returns an empty map for missing inputs without querying repositories', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      const service = new DeviceDataService(repo as any, redis as any);

      expect((await service.getDevicesLatestValues(['d1'])).size).toBe(0);
      expect((await service.getDevicesLatestValues([])).size).toBe(0);
      expect((await service.getDevicesLatestValues([], 'p1')).size).toBe(0);
      expect(repo.find).not.toHaveBeenCalled();

      const noRedis = new DeviceDataService(repo as any, undefined);
      expect((await noRedis.getDevicesLatestValues(['d1'], 'p1')).size).toBe(0);
      expect(repo.find).not.toHaveBeenCalled();
    });

    it('returns an empty map when no devices with a deviceCode are found', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      const service = new DeviceDataService(repo as any, redis as any);

      repo.find.mockResolvedValue([{ id: 'd1', deviceCode: null }]);
      const result = await service.getDevicesLatestValues(['d1'], 'p1');
      expect(result.size).toBe(0);
      expect(redis.readDevices).not.toHaveBeenCalled();

      repo.find.mockResolvedValue([]);
      expect((await service.getDevicesLatestValues(['d1'], 'p1')).size).toBe(0);
    });

    it('batches devices by code and regroups results by deviceId', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      repo.find.mockResolvedValue([
        { id: 'd1', deviceCode: 'C1' },
        { id: 'd2', deviceCode: 'C2' },
        { id: 'd3', deviceCode: 'C3' },
      ]);
      redis.readDevices.mockResolvedValue(
        new Map([
          ['C1', { t1: entry(1) }],
          ['C2', { t2: entry(2, 'bad') }],
        ]),
      );
      const service = new DeviceDataService(repo as any, redis as any);

      const result = await service.getDevicesLatestValues(['d1', 'd2', 'd3'], 'p1');

      expect(repo.find).toHaveBeenCalledWith({
        where: expect.any(Object),
        select: ['id', 'deviceCode'],
      });
      expect(redis.readDevices).toHaveBeenCalledWith('p1', ['C1', 'C2', 'C3']);
      expect(result.get('d1')).toEqual({
        t1: { value: 1, quality: 'good', timestamp: new Date('2026-01-01T00:00:00Z') },
      });
      expect(result.get('d2')?.t2.quality).toBe('bad');
      expect(result.get('d3')).toEqual({});
      expect(result.size).toBe(3);
    });

    it('returns an empty map when repository or Redis fails', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      const service = new DeviceDataService(repo as any, redis as any);

      repo.find.mockRejectedValue(new Error('db down'));
      expect((await service.getDevicesLatestValues(['d1'], 'p1')).size).toBe(0);

      repo.find.mockResolvedValue([{ id: 'd1', deviceCode: 'C1' }]);
      redis.readDevices.mockRejectedValue(new Error('redis down'));
      expect((await service.getDevicesLatestValues(['d1'], 'p1')).size).toBe(0);
    });
  });

  describe('exportProjectSnapshot', () => {
    it('builds a snapshot with empty tag maps when Redis is unavailable', async () => {
      const repo = makeRepo();
      repo.find.mockResolvedValue([
        { id: 'd1', deviceCode: 'C1', deviceName: 'Pump' },
        { id: 'd2', deviceCode: 'C2', deviceName: 'Valve' },
      ]);
      const service = new DeviceDataService(repo as any, undefined);

      const snapshot = await service.exportProjectSnapshot('p1');

      expect(repo.find).toHaveBeenCalledWith({ where: { projectId: 'p1' } });
      expect(snapshot.projectId).toBe('p1');
      expect(snapshot.exportedAt).toBeInstanceOf(Date);
      expect(snapshot.devices).toEqual([
        { id: 'd1', deviceCode: 'C1', deviceName: 'Pump', tags: {} },
        { id: 'd2', deviceCode: 'C2', deviceName: 'Valve', tags: {} },
      ]);
    });

    it('merges latest values from Redis readAll into each device', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      repo.find.mockResolvedValue([
        { id: 'd1', deviceCode: 'C1', deviceName: 'Pump' },
        { id: 'd2', deviceCode: 'C2', deviceName: 'Valve' },
      ]);
      redis.readAll.mockResolvedValue(new Map([['d1', { t1: entry(7) }]]));
      const service = new DeviceDataService(repo as any, redis as any);

      const snapshot = await service.exportProjectSnapshot('p1');

      expect(redis.readAll).toHaveBeenCalledWith('p1');
      expect(snapshot.devices[0].tags.t1).toEqual({
        value: 7,
        quality: 'good',
        timestamp: new Date('2026-01-01T00:00:00Z'),
      });
      expect(snapshot.devices[1].tags).toEqual({});
    });

    it('falls back to empty tag maps when Redis readAll rejects', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      repo.find.mockResolvedValue([{ id: 'd1', deviceCode: 'C1', deviceName: 'Pump' }]);
      redis.readAll.mockRejectedValue(new Error('redis unavailable'));
      const service = new DeviceDataService(repo as any, redis as any);

      const snapshot = await service.exportProjectSnapshot('p1');
      expect(snapshot.devices[0].tags).toEqual({});
    });

    it('propagates repository errors when loading devices', async () => {
      const repo = makeRepo();
      repo.find.mockRejectedValue(new Error('db offline'));
      const service = new DeviceDataService(repo as any, undefined);

      await expect(service.exportProjectSnapshot('p1')).rejects.toThrow('db offline');
    });
  });

  describe('updateLatestValue', () => {
    it('skips when Redis service is unavailable', async () => {
      const repo = makeRepo();
      const service = new DeviceDataService(repo as any, undefined);
      await service.updateLatestValue('t1', 'd1', 1, 'good', 'p1');
      expect(repo.findOne).not.toHaveBeenCalled();
    });

    it('skips when device lookup fails or device is missing', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      const service = new DeviceDataService(repo as any, redis as any);

      repo.findOne.mockRejectedValue(new Error('db down'));
      await service.updateLatestValue('t1', 'd1', 1, 'good', 'p1');

      repo.findOne.mockRejectedValue('raw error');
      await service.updateLatestValue('t1', 'd1', 1, 'good', 'p1');

      repo.findOne.mockResolvedValue(null);
      await service.updateLatestValue('t1', 'd1', 1, 'good', 'p1');

      expect(redis.write).not.toHaveBeenCalled();
    });

    it('skips when neither request nor device provides a projectId', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      repo.findOne.mockResolvedValue({ id: 'd1', deviceCode: 'C1', projectId: null });
      const service = new DeviceDataService(repo as any, redis as any);

      await service.updateLatestValue('t1', 'd1', 1, 'good');
      expect(redis.write).not.toHaveBeenCalled();
    });

    it('skips when device has no deviceCode', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      repo.findOne.mockResolvedValue({ id: 'd1', projectId: 'p1', deviceCode: '' });
      const service = new DeviceDataService(repo as any, redis as any);

      await service.updateLatestValue('t1', 'd1', 1, 'good', 'p1');
      expect(redis.write).not.toHaveBeenCalled();
    });

    it('writes the latest value using the supplied projectId', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      repo.findOne.mockResolvedValue({
        id: 'd1',
        deviceCode: 'C1',
        deviceName: 'Pump',
        projectId: 'p-device',
      });
      const service = new DeviceDataService(repo as any, redis as any);

      await service.updateLatestValue('t1', 'd1', 12.5, 'good', 'p-request');

      expect(redis.write).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 'p-request',
          deviceCode: 'C1',
          deviceId: 'd1',
          tagId: 't1',
          value: 12.5,
          quality: 'good',
          deviceName: 'Pump',
          timestamp: expect.any(Date),
        }),
      );
    });

    it('falls back to the device projectId when none is supplied', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      repo.findOne.mockResolvedValue({
        id: 'd1',
        deviceCode: 'C1',
        deviceName: undefined,
        projectId: 'p-device',
      });
      const service = new DeviceDataService(repo as any, redis as any);

      await service.updateLatestValue('t1', 'd1', 0, 'bad');

      expect(redis.write).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 'p-device',
          value: 0,
          quality: 'bad',
          deviceName: undefined,
        }),
      );
    });

    it('propagates Redis write failures', async () => {
      const repo = makeRepo();
      const redis = makeRedis();
      repo.findOne.mockResolvedValue({ id: 'd1', deviceCode: 'C1', projectId: 'p1' });
      redis.write.mockRejectedValue(new Error('write failed'));
      const service = new DeviceDataService(repo as any, redis as any);

      await expect(service.updateLatestValue('t1', 'd1', 1, 'good')).rejects.toThrow(
        'write failed',
      );
    });
  });
});
