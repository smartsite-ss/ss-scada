// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('@ss-node/ss-collector-sdk', () => {
  const base = jest.requireActual('../../../ss-collector-sdk/src/base-collector.service');
  const dataType = jest.requireActual('../../../ss-collector-sdk/src/data-type.util');
  return {
    BaseCollectorService: base.BaseCollectorService,
    isBooleanDataType: dataType.isBooleanDataType,
    isStringDataType: dataType.isStringDataType,
    CollectorPlugin: () => () => undefined,
    PluginCategory: { CUSTOM: 'custom' },
    IsolationMode: { CHILD_PROCESS: 'child_process' },
    PluginMonitorService: class {},
  };
});

import { Logger } from '@nestjs/common';
import { SimulatorFactory } from '../simulator-factory';
import { CachedSimulator } from '../simulators/variable-simulator.interface';
import { VirtualProtocolAdapter } from '../virtual-adapter';
import { VirtualReadStep } from '../virtual-read.step';

class TestVirtualAdapter extends VirtualProtocolAdapter {
  getTrackedClients(): ReadonlyMap<string, { client: any; connectedAt: Date }> {
    return this.getClientEntries();
  }

  isDeviceConnected(deviceId: string): boolean {
    return this.getConnectionStatus(deviceId);
  }
}

function fixedSimulation(value: number, updateIntervalSec = 1) {
  return {
    simulation: {
      enabled: true,
      mode: 'fixed',
      updateIntervalSec,
      params: { value },
    },
  };
}

function makeContext(overrides: Record<string, any> = {}): any {
  return {
    tagId: 'tag-001',
    deviceId: 'virtual-device',
    projectId: 'project-001',
    rawValue: null,
    transformedValue: null,
    quality: '',
    shouldPersist: false,
    shouldPublish: false,
    startTime: Date.now(),
    errors: [],
    ...overrides,
  };
}

describe('VirtualProtocolAdapter', () => {
  let factory: SimulatorFactory;
  let monitor: { writeLog: jest.Mock };
  let service: TestVirtualAdapter;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'debug').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();

    factory = new SimulatorFactory();
    monitor = { writeLog: jest.fn() };
    service = new TestVirtualAdapter(factory, monitor as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ------------------------------------------------------------
  // adapter contract
  // ------------------------------------------------------------

  it('TC-VIRT-001: should connect with a simulator map and track the virtual client', async () => {
    const client = await service.connect({ id: 'virtual-device' });

    expect(client.deviceId).toBe('virtual-device');
    expect(client.simulators).toBeInstanceOf(Map);
    expect(service.getTrackedClients().get('virtual-device')!.client).toBe(client);
    expect(service.isDeviceConnected('virtual-device')).toBe(true);
  });

  it('TC-VIRT-002: should return the same client when connecting an already connected device', async () => {
    const first = await service.connect({ id: 'virtual-device' });
    const second = await service.connect({ id: 'virtual-device' });

    expect(second).toBe(first);
    expect(service.getTrackedClients().size).toBe(1);
  });

  it('TC-VIRT-003: should generate values through the factory and cache simulators on the client', async () => {
    const client = await service.connect({ id: 'virtual-device' });
    const tag = { id: 'tag-001', name: 'Preset', ...fixedSimulation(42) };

    const result = await service.readTag(client, tag as any);

    expect(result).toEqual(
      expect.objectContaining({ tagId: 'tag-001', value: 42, quality: 'good' }),
    );
    expect(result.timestamp).toBeInstanceOf(Date);
    expect(client.simulators.has('tag-001')).toBe(true);
    expect(factory.size).toBe(1);
  });

  it('TC-VIRT-004: should apply writes to the cached simulator', async () => {
    const client = await service.connect({ id: 'virtual-device' });
    const tag = { id: 'tag-001', ...fixedSimulation(1) };
    await service.readTag(client, tag as any);

    await service.writeTag(client, tag as any, 99);
    const afterWrite = await service.readTag(client, tag as any);

    expect(afterWrite.value).toBe(99);
  });

  it('TC-VIRT-005: should ignore writes for tags that have not been read yet', async () => {
    const client = await service.connect({ id: 'virtual-device' });

    await expect(
      service.writeTag(client, { id: 'never-read' } as any, 7),
    ).resolves.toBeUndefined();
    expect(client.simulators.size).toBe(0);
  });

  it('TC-VIRT-006: should clear simulators and connection state on disconnect', async () => {
    const client = await service.connect({ id: 'virtual-device' });
    await service.readTag(client, { id: 'tag-001', ...fixedSimulation(5) } as any);

    await service.disconnect(client);

    expect(client.simulators.size).toBe(0);
    expect(service.isDeviceConnected('virtual-device')).toBe(false);
  });

  it('TC-VIRT-007: should always accept channel config and precheck', async () => {
    expect(await service.validateChannelConfig({})).toEqual({ valid: true, errors: [] });
    expect(await service.precheckConnection({ deviceId: 'virtual-device' })).toEqual({
      valid: true,
      errors: [],
    });
  });

  it('TC-VIRT-008: should warm up the factory and log activation through the monitor', async () => {
    const warmup = jest.fn();
    (factory as any).warmup = warmup;

    await service.onActivate();

    expect(warmup).toHaveBeenCalledTimes(1);
    expect(monitor.writeLog).toHaveBeenCalledWith(
      'virtual',
      'INFO',
      expect.stringContaining('激活成功'),
    );
  });

  it('TC-VIRT-009: should clean up connections and log deactivation through the monitor', async () => {
    await service.connect({ id: 'virtual-device' });

    await service.onDeactivate();

    expect(monitor.writeLog).toHaveBeenCalledWith(
      'virtual',
      'INFO',
      expect.stringContaining('已停用'),
    );
    expect(service.getTrackedClients().size).toBe(0);
  });

  // ------------------------------------------------------------
  // simulator factory
  // ------------------------------------------------------------

  it('TC-VIRT-010: should cache simulators per tag id and expose size/get/remove/clear', () => {
    const config = fixedSimulation(10);
    const first = factory.getOrCreate('tag-001', config);
    const second = factory.getOrCreate('tag-001', config);
    const other = factory.getOrCreate('tag-002', config);

    expect(first).toBeInstanceOf(CachedSimulator);
    expect(second).toBe(first);
    expect(other).not.toBe(first);
    expect(factory.size).toBe(2);
    expect(factory.get('tag-001')).toBe(first);

    factory.remove('tag-001');
    expect(factory.get('tag-001')).toBeUndefined();
    factory.clear();
    expect(factory.size).toBe(0);
  });

  it('TC-VIRT-011: should infer bool, string and range modes from the data type', () => {
    const boolSimulator = factory.getOrCreate('bool-tag', { dataType: 'boolean' });
    const stringSimulator = factory.getOrCreate('string-tag', { dataType: 'string' });
    const numericSimulator = factory.getOrCreate('numeric-tag', { dataType: 'float32' });

    expect(boolSimulator.getConfig().mode).toBe('bool');
    expect(stringSimulator.getConfig().mode).toBe('string');
    expect(numericSimulator.getConfig().mode).toBe('range');
    expect(numericSimulator.getConfig().params).toEqual(
      expect.objectContaining({ min: 0, max: 100, pattern: 'random_walk' }),
    );
  });

  it('TC-VIRT-012: should update simulator configuration in place', () => {
    factory.getOrCreate('tag-001', fixedSimulation(1));
    const newConfig = fixedSimulation(88).simulation;

    factory.update('tag-001', newConfig as any);

    expect(factory.get('tag-001')!.generate()).toBe(88);
  });

  it('TC-VIRT-013: should throw for an unsupported simulation mode', () => {
    const badConfig = {
      simulation: { enabled: true, mode: 'unknown-mode', updateIntervalSec: 1, params: {} },
    };

    expect(() => factory.getOrCreate('bad-tag', badConfig)).toThrow(
      '不支持的仿真模式: unknown-mode',
    );
    expect(factory.size).toBe(0);
  });

  // ------------------------------------------------------------
  // pipeline read step
  // ------------------------------------------------------------

  it('TC-VIRT-020: should generate a value and inject default alarms for numeric tags', async () => {
    const step = new VirtualReadStep(factory);
    const ctx = makeContext({ tagConfig: fixedSimulation(33) });

    const result = await step.process(ctx);

    expect(step.name).toBe('VirtualRead');
    expect(step.order).toBe(0);
    expect(result.rawValue).toBe(33);
    expect(result.quality).toBe('good');
    expect(result.rawTimestamp).toBeInstanceOf(Date);
    expect(result.tagConfig.alarms).toHaveLength(2);
    expect(result.tagConfig.alarmLimits).toEqual({
      high: 55,
      low: 15,
      highHigh: 70,
      lowLow: 5,
    });
    expect(result.errors).toHaveLength(0);
  });

  it('TC-VIRT-021: should not inject default alarms for bool/string tags or existing alarms', async () => {
    const step = new VirtualReadStep(factory);
    const boolCtx = makeContext({
      tagId: 'bool-tag',
      tagConfig: { dataType: 'boolean', ...fixedSimulation(true) },
    });
    const stringCtx = makeContext({
      tagId: 'string-tag',
      tagConfig: { dataType: 'string' },
    });
    const configuredCtx = makeContext({
      tagId: 'configured',
      tagConfig: { alarms: [{ type: 'limit' }], ...fixedSimulation(7) },
    });

    await step.process(boolCtx);
    await step.process(stringCtx);
    await step.process(configuredCtx);

    expect(boolCtx.tagConfig.alarms).toBeUndefined();
    expect(stringCtx.tagConfig.alarms).toBeUndefined();
    expect(configuredCtx.tagConfig.alarms).toHaveLength(1);
    expect(configuredCtx.tagConfig.alarmLimits).toBeUndefined();
  });

  it('TC-VIRT-022: should mark the pipeline context bad when generation fails', async () => {
    const failingFactory = {
      getOrCreate: jest.fn(() => {
        throw new Error('simulator unavailable');
      }),
    } as unknown as SimulatorFactory;
    const step = new VirtualReadStep(failingFactory);
    const ctx = makeContext();

    const result = await step.process(ctx);

    expect(result.rawValue).toBeNull();
    expect(result.quality).toBe('bad');
    expect(result.errors).toEqual([
      { step: 'VirtualRead', message: 'simulator unavailable' },
    ]);
  });
});
