// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

// ============================================================
// nodes7 is an optional dependency; register a virtual mock so
// the adapter always takes the real-client code path in tests.
// ============================================================
jest.mock('nodes7', () => jest.fn(), { virtual: true });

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
import { S7Service } from '../s7.service';

const S7Client = require('nodes7') as jest.Mock;

class TestS7Service extends S7Service {
  getTrackedClients(): ReadonlyMap<string, { client: any; connectedAt: Date }> {
    return this.getClientEntries();
  }
}

function makeDevice(connection: Record<string, any> = {}) {
  return { id: 'plc-001', name: 'S7 PLC', connection };
}

function floatBuffer(value: number): Buffer {
  const buffer = Buffer.alloc(4);
  buffer.writeFloatBE(value, 0);
  return buffer;
}

describe('S7Service', () => {
  let service: TestS7Service;
  let mockClient: any;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'debug').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();

    mockClient = {
      initiateConnection: jest.fn((_config: any, callback: Function) => callback(null)),
      connect: jest.fn().mockResolvedValue(undefined),
      disconnect: jest.fn().mockResolvedValue(undefined),
      readArea: jest.fn().mockResolvedValue(floatBuffer(12.5)),
      writeArea: jest.fn().mockResolvedValue(undefined),
    };
    S7Client.mockImplementation(() => mockClient);
    service = new TestS7Service();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ------------------------------------------------------------
  // connect
  // ------------------------------------------------------------

  it('TC-S7-001: should track the real nodes7 client returned by the library', async () => {
    const result = await service.connect(
      makeDevice({ host: '192.168.0.5', rack: 1, slot: 3, port: 102 }),
    );

    expect(S7Client).toHaveBeenCalledWith({ silent: true });
    expect(mockClient.initiateConnection).toHaveBeenCalledWith(
      {
        port: 102,
        host: '192.168.0.5',
        rack: 1,
        slot: 3,
        timeout: 10000,
      },
      expect.any(Function),
    );
    expect(mockClient.connect).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      type: 's7',
      deviceId: 'plc-001',
      config: expect.objectContaining({ host: '192.168.0.5', rack: 1, slot: 3 }),
    });
    expect(result).not.toBe(mockClient);
    expect(service.getTrackedClients().get('plc-001')!.client).toBe(mockClient);
    expect(service.isConnected('plc-001')).toBe(true);
  });

  it('TC-S7-002: should pick slot 1 for S7-1200/1500 and slot 2 otherwise', async () => {
    const modern = await service.connect(
      makeDevice({ host: '192.168.0.6', cpuType: 'S7-1500' }),
    );
    expect(modern.config.slot).toBe(1);

    const legacy = await service.connect({
      id: 'plc-002',
      connection: { host: '192.168.0.7' },
    });
    expect(legacy.config.slot).toBe(2);
    expect(legacy.deviceId).toBe('plc-002');
    expect(mockClient.connect).toHaveBeenCalledTimes(2);
  });

  it('TC-S7-003: should propagate connection failures', async () => {
    mockClient.connect.mockRejectedValueOnce(new Error('connection refused'));

    await expect(service.connect(makeDevice())).rejects.toThrow('connection refused');
    expect(service.getTrackedClients().size).toBe(0);
  });

  it('TC-S7-004: should reuse an existing connection for the same device', async () => {
    await service.connect(makeDevice());
    const second = await service.connect(makeDevice({ host: 'other-host' }));

    expect(S7Client).toHaveBeenCalledTimes(1);
    expect(mockClient.connect).toHaveBeenCalledTimes(1);
    expect(second.deviceId).toBe('plc-001');
  });

  // ------------------------------------------------------------
  // reads
  // ------------------------------------------------------------

  it('TC-S7-010: should read a REAL value and pass the DB area parameters', async () => {
    const result = await service.readTag(mockClient, {
      id: 'temperature',
      address: '0',
      area: 'DB',
      dbNumber: 5,
      s7DataType: 'REAL',
    });

    expect(mockClient.readArea).toHaveBeenCalledWith(0x84, 5, 0, 4, 0x02);
    expect(result.value).toBe(12.5);
    expect(result.quality).toBe('good');
  });

  it('TC-S7-011: should extract a bit using bitOffset', async () => {
    mockClient.readArea.mockResolvedValueOnce(Buffer.from([0b00000100]));

    const result = await service.readTag(mockClient, {
      id: 'running',
      area: 'DB',
      byteOffset: 8,
      bitOffset: 2,
    });

    expect(mockClient.readArea).toHaveBeenCalledWith(0x84, 1, 8, 1, 0x02);
    expect(result.value).toBe(true);
  });

  it('TC-S7-012: should decode INT and STRING values', async () => {
    const intBuffer = Buffer.alloc(2);
    intBuffer.writeInt16BE(-42, 0);
    mockClient.readArea.mockResolvedValueOnce(intBuffer);
    const intResult = await service.readTag(mockClient, {
      id: 'counter',
      s7DataType: 'INT',
      byteOffset: 0,
    });

    const stringBuffer = Buffer.alloc(16);
    stringBuffer.write('HELLO', 0, 'ascii');
    mockClient.readArea.mockResolvedValueOnce(stringBuffer);
    const stringResult = await service.readTag(mockClient, {
      id: 'label',
      s7DataType: 'STRING',
      byteOffset: 2,
    });

    expect(intResult.value).toBe(-42);
    expect(mockClient.readArea.mock.calls[0]).toEqual([0x84, 1, 0, 2, 0x02]);
    expect(stringResult.value).toBe('HELLO');
    expect(mockClient.readArea.mock.calls[1]).toEqual([0x84, 1, 2, 256, 0x02]);
  });

  it('TC-S7-013: should apply a transform to the decoded numeric value', async () => {
    const result = await service.readTag(mockClient, {
      id: 'scaled',
      s7DataType: 'REAL',
      byteOffset: 0,
      transform: { scale: 2, offset: 1, precision: 1 },
    });

    expect(result.value).toBe(26);
  });

  it('TC-S7-014: should return bad quality with the error message on read failure', async () => {
    mockClient.readArea.mockRejectedValueOnce(new Error('readArea failed'));

    const result = await service.readTag(mockClient, {
      id: 'failed',
      s7DataType: 'REAL',
    });

    expect(result.quality).toBe('bad');
    expect(result.value).toBeNull();
    expect(result.error).toBe('readArea failed');
  });

  // ------------------------------------------------------------
  // writes / disconnect
  // ------------------------------------------------------------

  it('TC-S7-020: should write a REAL value through writeArea', async () => {
    await service.writeTag(
      mockClient,
      { id: 'setpoint', area: 'DB', dbNumber: 3, byteOffset: 6, s7DataType: 'REAL' },
      3.5,
    );

    expect(mockClient.writeArea).toHaveBeenCalledTimes(1);
    const [area, db, offset, buffer, transport] = mockClient.writeArea.mock.calls[0];
    expect([area, db, offset, transport]).toEqual([0x84, 3, 6, 0x02]);
    expect(buffer.readFloatBE(0)).toBe(3.5);
  });

  it('TC-S7-021: should encode a BOOL value as a single byte', async () => {
    await service.writeTag(
      mockClient,
      { id: 'enable', s7DataType: 'BOOL', byteOffset: 1 },
      true,
    );

    const buffer = mockClient.writeArea.mock.calls[0][3] as Buffer;
    expect(buffer.length).toBe(1);
    expect(buffer[0]).toBe(1);
  });

  it('TC-S7-022: should propagate a write failure', async () => {
    mockClient.writeArea.mockRejectedValue(new Error('writeArea failed'));

    await expect(
      service.writeTag(
        mockClient,
        { id: 'bad-write', s7DataType: 'REAL', maxRetries: 1 },
        1,
      ),
    ).rejects.toThrow('writeArea failed');
    expect(mockClient.writeArea).toHaveBeenCalledTimes(1);
  });

  it('TC-S7-023: should disconnect the real client and clear state', async () => {
    await service.connect(makeDevice());

    await service.disconnect(mockClient);

    expect(mockClient.disconnect).toHaveBeenCalledTimes(1);
    expect(service.isConnected('plc-001')).toBe(false);
    expect(service.getTrackedClients().size).toBe(0);
  });

  // ------------------------------------------------------------
  // grouping / validation
  // ------------------------------------------------------------

  it('TC-S7-030: should group contiguous DB tags and isolate non-DB tags', () => {
    const batches = service.optimizeReads([
      { id: 'a', area: 'DB', byteOffset: 0, s7DataType: 'REAL' },
      { id: 'b', area: 'DB', byteOffset: 4, s7DataType: 'INT' },
      { id: 'c', area: 'PE', byteOffset: 0, s7DataType: 'BOOL' },
    ] as any);

    expect(batches).toHaveLength(2);
    expect(batches.some((batch) => batch.map((tag) => tag.id).join(',') === 'a,b')).toBe(true);
    expect(batches.some((batch) => batch[0].id === 'c')).toBe(true);
  });

  it('TC-S7-031: should validate host and rack/slot ranges', async () => {
    const invalid = await service.validateChannelConfig({ host: 'bad host', rack: 40, slot: 99 });

    expect(invalid.valid).toBe(false);
    expect(invalid.errors.map((error) => error.field)).toEqual(['host', 'rack', 'slot']);

    const valid = await service.validateChannelConfig({ host: '192.168.0.1', rack: 0, slot: 2 });
    expect(valid).toEqual({ valid: true, errors: [] });
  });

  it('TC-S7-032: should tolerate a client without a disconnect method', async () => {
    const clientWithoutDisconnect = { readArea: jest.fn(), writeArea: jest.fn() };

    await expect(service.disconnect(clientWithoutDisconnect)).resolves.toBeUndefined();
  });
});
