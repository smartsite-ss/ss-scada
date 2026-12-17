// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

// ============================================================
// The adapter uses modbus-serial's ModbusRTU client at runtime.
// Mock the library with a network-free client double.
// ============================================================
jest.mock('modbus-serial', () => ({ ModbusRTU: jest.fn() }));

jest.mock('@ss-node/ss-collector-sdk', () => {
  const base = jest.requireActual('../../../ss-collector-sdk/src/base-collector.service');
  const transform = jest.requireActual('../../../ss-collector-sdk/src/value-transform.util');
  const validator = jest.requireActual('../../../ss-collector-sdk/src/config-validator.util');
  return {
    BaseCollectorService: base.BaseCollectorService,
    ValueTransformUtil: transform.ValueTransformUtil,
    ConfigValidator: validator.ConfigValidator,
    CollectorPlugin: () => () => undefined,
    PluginCategory: { INDUSTRIAL_BUS: 'industrial_bus', IOT: 'iot', CUSTOM: 'custom' },
  };
});

import { Logger } from '@nestjs/common';
import { ModbusService } from '../modbus.service.v2';

const ModbusRTU = require('modbus-serial').ModbusRTU as jest.Mock;

class TestModbusService extends ModbusService {
  getTrackedClients(): ReadonlyMap<string, { client: any; connectedAt: Date }> {
    return this.getClientEntries();
  }
}

function makeDevice(connection: Record<string, any> = {}) {
  return { id: 'dev-001', name: 'PLC-1', connection };
}

function makeTag(overrides: Record<string, any> = {}) {
  return { id: 'tag-001', address: '100', dataType: 'holding', ...overrides };
}

describe('ModbusService (v2)', () => {
  let service: TestModbusService;
  let mockClient: any;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'debug').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();

    mockClient = {
      isOpen: true,
      connectTCP: jest.fn((_host: string, _options: any, callback: Function) => callback(null)),
      setID: jest.fn(),
      setTimeout: jest.fn(),
      close: jest.fn((callback: Function) => callback(null)),
      readHoldingRegisters: jest.fn((_address: number, _length: number, callback: Function) =>
        callback(null, { data: [1234] }),
      ),
      readInputRegisters: jest.fn((_address: number, _length: number, callback: Function) =>
        callback(null, { data: [77] }),
      ),
      readCoils: jest.fn((_address: number, _length: number, callback: Function) =>
        callback(null, { data: [true] }),
      ),
      readDiscreteInputs: jest.fn((_address: number, _length: number, callback: Function) =>
        callback(null, { data: [false] }),
      ),
      writeRegister: jest.fn((_address: number, _value: number, callback: Function) =>
        callback(null),
      ),
      writeCoil: jest.fn((_address: number, _value: boolean, callback: Function) =>
        callback(null),
      ),
    };
    ModbusRTU.mockImplementation(() => mockClient);
    service = new TestModbusService();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ------------------------------------------------------------
  // connect
  // ------------------------------------------------------------

  it('TC-MDB-001: should track the real ModbusRTU client returned by the library', async () => {
    const result = await service.connect(
      makeDevice({ host: '192.168.1.10', port: 1502, unitId: 3, timeout: 50 }),
    );

    expect(ModbusRTU).toHaveBeenCalledTimes(1);
    expect(mockClient.connectTCP).toHaveBeenCalledWith(
      '192.168.1.10',
      { port: 1502 },
      expect.any(Function),
    );
    expect(mockClient.setID).toHaveBeenCalledWith(3);
    expect(mockClient.setTimeout).toHaveBeenCalledWith(50);
    // The handle carries metadata, while reads/writes use the actual protocol client
    expect(result).toEqual({
      type: 'modbus',
      deviceId: 'dev-001',
      config: expect.objectContaining({ host: '192.168.1.10', port: 1502, unitId: 3 }),
    });
    expect(result).not.toBe(mockClient);
    expect(service.getTrackedClients().get('dev-001')!.client).toBe(mockClient);
    expect(service.isConnected('dev-001')).toBe(true);
  });

  it('TC-MDB-002: should apply default host, port, unit id and timeout', async () => {
    const result = await service.connect(makeDevice({ timeout: 50 }));

    expect(mockClient.connectTCP).toHaveBeenCalledWith(
      '127.0.0.1',
      { port: 502 },
      expect.any(Function),
    );
    expect(mockClient.setID).toHaveBeenCalledWith(1);
    expect(result.config).toEqual({
      host: '127.0.0.1',
      port: 502,
      unitId: 1,
      timeout: 50,
      reconnectInterval: 30000,
    });
  });

  it('TC-MDB-003: should reject when the transport reports a connection error', async () => {
    mockClient.connectTCP = jest.fn((_host: string, _options: any, callback: Function) =>
      callback(new Error('refused')),
    );

    await expect(service.connect(makeDevice({ timeout: 50 }))).rejects.toThrow(
      'Modbus connect failed: refused',
    );
    expect(service.getTrackedClients().size).toBe(0);
  });

  it('TC-MDB-004: should reuse a live client when the device is already connected', async () => {
    await service.connect(makeDevice({ timeout: 50 }));

    const second = await service.connect(makeDevice({ host: 'changed-host', timeout: 50 }));

    expect(ModbusRTU).toHaveBeenCalledTimes(1);
    expect(mockClient.connectTCP).toHaveBeenCalledTimes(1);
    expect(second.type).toBe('modbus');
    expect(service.getTrackedClients().get('dev-001')!.client).toBe(mockClient);
  });

  // ------------------------------------------------------------
  // reads
  // ------------------------------------------------------------

  it('TC-MDB-010: should read a holding register and apply the tag transform', async () => {
    const result = await service.readTag(
      mockClient,
      makeTag({ transform: { scale: 2, offset: 1, precision: 0 } }),
    );

    expect(mockClient.readHoldingRegisters).toHaveBeenCalledWith(
      100,
      1,
      expect.any(Function),
    );
    expect(result).toEqual(
      expect.objectContaining({ tagId: 'tag-001', rawValue: 1234, value: 2469, quality: 'good' }),
    );
    expect(result.timestamp).toBeInstanceOf(Date);
  });

  it('TC-MDB-011: should read input registers', async () => {
    const result = await service.readTag(mockClient, makeTag({ dataType: 'input' }));

    expect(mockClient.readInputRegisters).toHaveBeenCalledWith(100, 1, expect.any(Function));
    expect(result.rawValue).toBe(77);
    expect(result.value).toBe(77);
  });

  it('TC-MDB-012: should convert coil values to booleans and raw 0/1', async () => {
    const result = await service.readTag(mockClient, makeTag({ dataType: 'coil' }));

    expect(mockClient.readCoils).toHaveBeenCalledWith(100, 1, expect.any(Function));
    expect(result.value).toBe(true);
    expect(result.rawValue).toBe(1);
  });

  it('TC-MDB-013: should convert discrete input values to booleans', async () => {
    const result = await service.readTag(mockClient, makeTag({ dataType: 'discrete' }));

    expect(mockClient.readDiscreteInputs).toHaveBeenCalledWith(100, 1, expect.any(Function));
    expect(result.value).toBe(false);
    expect(result.rawValue).toBe(0);
  });

  it('TC-MDB-014: should return bad quality when a read fails instead of throwing', async () => {
    mockClient.readHoldingRegisters = jest.fn((_a: number, _b: number, callback: Function) =>
      callback(new Error('timeout')),
    );

    const result = await service.readTag(mockClient, makeTag());

    expect(result.quality).toBe('bad');
    expect(result.value).toBeNull();
    expect(result.error).toBe('timeout');
  });

  it('TC-MDB-015: should still throw for an invalid address', async () => {
    await expect(service.readTag(mockClient, makeTag({ address: 'not-a-number' }))).rejects.toThrow(
      'Invalid address for tag tag-001: not-a-number',
    );
  });

  it('TC-MDB-016: should report an unsupported data type as a bad-quality result', async () => {
    const result = await service.readTag(mockClient, makeTag({ dataType: 'unknown-type' }));

    expect(result.quality).toBe('bad');
    expect(result.error).toBe('Unsupported data type: unknown-type');
  });

  it('TC-MDB-017: should merge contiguous registers in a batch read', async () => {
    mockClient.readHoldingRegisters = jest.fn((_a: number, _b: number, callback: Function) =>
      callback(null, { data: [10, 20] }),
    );

    const results = await service.readBatch(mockClient, [
      { id: 't1', address: '0', dataType: 'holding' },
      { id: 't2', address: '1', dataType: 'holding' },
    ]);

    expect(mockClient.readHoldingRegisters).toHaveBeenCalledWith(0, 2, expect.any(Function));
    expect(results.map((item) => item.value)).toEqual([10, 20]);
  });

  // ------------------------------------------------------------
  // writes / disconnect
  // ------------------------------------------------------------

  it('TC-MDB-020: should write a holding register with a numeric value', async () => {
    await service.writeTag(mockClient, makeTag(), '42');

    expect(mockClient.writeRegister).toHaveBeenCalledWith(100, 42, expect.any(Function));
  });

  it('TC-MDB-021: should convert a boolean value to 1 or 0 for holding registers', async () => {
    await service.writeTag(mockClient, makeTag({ maxRetries: 1 }), true);

    expect(mockClient.writeRegister).toHaveBeenCalledWith(100, 1, expect.any(Function));
  });

  it('TC-MDB-022: should write coil values as booleans', async () => {
    await service.writeTag(mockClient, makeTag({ dataType: 'coil' }), false);

    expect(mockClient.writeCoil).toHaveBeenCalledWith(100, false, expect.any(Function));
  });

  it('TC-MDB-023: should reject writes to unsupported data types', async () => {
    await expect(
      service.writeTag(mockClient, makeTag({ dataType: 'input', maxRetries: 1 }), 1),
    ).rejects.toThrow('Cannot write to data type: input');
    expect(mockClient.writeRegister).not.toHaveBeenCalled();
  });

  it('TC-MDB-024: should close the real client and clear connection state on disconnect', async () => {
    await service.connect(makeDevice({ timeout: 50 }));

    await service.disconnect(mockClient);

    expect(mockClient.close).toHaveBeenCalledTimes(1);
    expect(service.isConnected('dev-001')).toBe(false);
    expect(service.getTrackedClients().size).toBe(0);
  });

  it('TC-MDB-025: should validate host, port and unit id ranges', async () => {
    const invalid = await service.validateChannelConfig({
      host: 'bad host',
      port: 70000,
      unitId: 300,
    });

    expect(invalid.valid).toBe(false);
    expect(invalid.errors.map((error) => error.field)).toEqual(['host', 'port', 'unitId']);

    const valid = await service.validateChannelConfig({
      host: '192.168.1.1',
      port: 502,
      unitId: 1,
    });
    expect(valid).toEqual({ valid: true, errors: [] });
  });
});
