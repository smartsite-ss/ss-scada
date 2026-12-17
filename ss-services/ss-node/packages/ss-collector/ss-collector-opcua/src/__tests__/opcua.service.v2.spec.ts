// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('node-opcua', () => {
  const Variant = jest.fn().mockImplementation(function (this: any, options: any) {
    this.dataType = options.dataType;
    this.value = options.value;
  });
  return {
    OPCUAClient: { create: jest.fn() },
    SecurityPolicy: {
      None: 'None',
      Basic128Rsa15: 'Basic128Rsa15',
      Basic256: 'Basic256',
      Basic256Sha256: 'Basic256Sha256',
    },
    MessageSecurityMode: { None: 1, Sign: 2, SignAndEncrypt: 3 },
    UserTokenType: { UserName: 1 },
    AttributeIds: { Value: 1, BrowseName: 2, DisplayName: 3, NodeClass: 4, DataType: 5 },
    TimestampsToReturn: { Both: 1 },
    DataType: { Boolean: 1, Int32: 6, Double: 9, String: 12, ByteString: 15, Variant: 24 },
    Variant,
    coerceNodeId: jest.fn((nodeId: string) => ({ nodeId })),
  };
});

jest.mock('@ss-node/ss-collector-sdk', () => {
  const base = jest.requireActual('../../../ss-collector-sdk/src/base-collector.service');
  const validator = jest.requireActual('../../../ss-collector-sdk/src/config-validator.util');
  return {
    BaseCollectorService: base.BaseCollectorService,
    ConfigValidator: validator.ConfigValidator,
    CollectorPlugin: () => () => undefined,
    PluginCategory: { INDUSTRIAL_BUS: 'industrial_bus', IOT: 'iot', CUSTOM: 'custom' },
  };
});

import { Logger } from '@nestjs/common';
import * as opcua from 'node-opcua';
import { OpcUaService } from '../opcua.service.v2';

const mockedOpcua = opcua as any;

class TestOpcUaService extends OpcUaService {
  getTrackedClients(): ReadonlyMap<string, { client: any; connectedAt: Date }> {
    return this.getClientEntries();
  }
}

function makeDevice(connection: Record<string, any> = {}) {
  return { id: 'session-001', endpointUrl: 'opc.tcp://localhost:4840', ...connection };
}

describe('OpcUaService (v2)', () => {
  let service: TestOpcUaService;
  let mockClient: any;
  let mockSession: any;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'debug').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();

    mockSession = {
      read: jest.fn().mockResolvedValue({
        value: { value: 42 },
        statusCode: { isGood: () => true, isUncertain: () => false },
        sourceTimestamp: new Date('2025-01-01T10:00:00Z'),
      }),
      write: jest.fn().mockResolvedValue(undefined),
      browse: jest.fn().mockResolvedValue({ references: [] }),
      createSubscription2: jest.fn(),
      close: jest.fn().mockResolvedValue(undefined),
    };
    mockClient = {
      connect: jest.fn().mockResolvedValue(undefined),
      createSession: jest.fn().mockResolvedValue(mockSession),
    };
    mockedOpcua.OPCUAClient.create.mockReturnValue(mockClient);
    service = new TestOpcUaService();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ------------------------------------------------------------
  // connect
  // ------------------------------------------------------------

  it('TC-OPCUA-001: should track the real session and return the underlying client', async () => {
    const result = await service.connect(makeDevice());

    expect(mockedOpcua.OPCUAClient.create).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionStrategy: { maxRetry: 10, initialDelay: 1000, maxDelay: 20000 },
        securityMode: 1,
        securityPolicy: 'None',
        endpointMustExist: false,
      }),
    );
    expect(mockClient.connect).toHaveBeenCalledWith('opc.tcp://localhost:4840');
    expect(mockClient.createSession).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      type: 'opcua',
      sessionId: 'session-001',
      config: expect.objectContaining({ endpointUrl: 'opc.tcp://localhost:4840' }),
      client: mockClient,
    });
    expect(service.getTrackedClients().get('session-001')!.client).toBe(mockSession);
    expect(service.isConnected('session-001')).toBe(true);
  });

  it('TC-OPCUA-002: should create an authenticated session when credentials are provided', async () => {
    await service.connect(makeDevice({ username: 'opcuser', password: 'secret' }));

    expect(mockClient.createSession).toHaveBeenCalledWith({
      userIdentity: {
        type: 1,
        userName: 'opcuser',
        password: 'secret',
      },
    });
  });

  it('TC-OPCUA-003: should propagate connection failures without tracking a session', async () => {
    mockClient.connect.mockRejectedValueOnce(new Error('endpoint unreachable'));

    await expect(service.connect(makeDevice())).rejects.toThrow('endpoint unreachable');
    expect(service.getTrackedClients().size).toBe(0);
  });

  it('TC-OPCUA-004: should reuse the existing session for a connected device', async () => {
    await service.connect(makeDevice());
    const second = await service.connect(makeDevice({ endpointUrl: 'opc.tcp://other:4840' }));

    expect(mockedOpcua.OPCUAClient.create).toHaveBeenCalledTimes(1);
    expect(mockClient.connect).toHaveBeenCalledTimes(1);
    expect(second.type).toBe('opcua');
  });

  // ------------------------------------------------------------
  // reads
  // ------------------------------------------------------------

  it('TC-OPCUA-010: should read a node with coerceNodeId and map a good status', async () => {
    const result = await service.readTag(mockSession, { id: 'temperature', nodeId: 'ns=1;s=Temp' });

    expect(mockedOpcua.coerceNodeId).toHaveBeenCalledWith('ns=1;s=Temp');
    expect(mockSession.read).toHaveBeenCalledWith({
      nodeId: { nodeId: 'ns=1;s=Temp' },
      attributeId: 1,
    });
    expect(result).toEqual(
      expect.objectContaining({ tagId: 'temperature', value: 42, quality: 'good' }),
    );
    expect(result.timestamp).toEqual(new Date('2025-01-01T10:00:00Z'));
  });

  it('TC-OPCUA-011: should map non-good status codes to bad quality', async () => {
    mockSession.read.mockResolvedValueOnce({
      value: { value: null },
      statusCode: { isGood: () => false, isUncertain: () => false },
    });

    const result = await service.readTag(mockSession, { id: 'bad-node', nodeId: 'ns=1;s=Bad' });

    expect(result.quality).toBe('bad');
  });

  it('TC-OPCUA-012: should return bad quality with the error message on read failure', async () => {
    mockSession.read.mockRejectedValueOnce(new Error('session closed'));

    const result = await service.readTag(mockSession, { id: 'failed', nodeId: 'ns=1;s=X' });

    expect(result.quality).toBe('bad');
    expect(result.error).toBe('session closed');
    expect(result.value).toBeNull();
  });

  it('TC-OPCUA-013: should reject reads without a node id', async () => {
    await expect(service.readTag(mockSession, { id: 'no-node' })).rejects.toThrow(
      'Node ID not specified for tag no-node',
    );
  });

  // ------------------------------------------------------------
  // writes
  // ------------------------------------------------------------

  it('TC-OPCUA-020: should infer Int32 for integer writes', async () => {
    await service.writeTag(mockSession, { id: 'setpoint', nodeId: 'ns=1;s=Set' }, 5);

    expect(mockSession.write).toHaveBeenCalledTimes(1);
    const writeArgs = mockSession.write.mock.calls[0][0];
    expect(writeArgs).toEqual(
      expect.objectContaining({
        nodeId: { nodeId: 'ns=1;s=Set' },
        attributeId: 1,
      }),
    );
    expect(writeArgs.value).toEqual(expect.objectContaining({ dataType: 6, value: 5 }));
  });

  it('TC-OPCUA-021: should infer Boolean, Double and String variant types', async () => {
    await service.writeTag(mockSession, { id: 'b', nodeId: 'b' }, true);
    await service.writeTag(mockSession, { id: 'd', nodeId: 'd' }, 1.25);
    await service.writeTag(mockSession, { id: 's', nodeId: 's' }, 'text');

    const variants = mockSession.write.mock.calls.map((call: any[]) => call[0].value);
    expect(variants.map((variant: any) => variant.dataType)).toEqual([1, 9, 12]);
    expect(variants.map((variant: any) => variant.value)).toEqual([true, 1.25, 'text']);
  });

  it('TC-OPCUA-022: should reject writes without a node id and propagate write failures', async () => {
    await expect(service.writeTag(mockSession, { id: 'no-node' }, 1)).rejects.toThrow(
      'Node ID not specified for tag no-node',
    );

    mockSession.write.mockRejectedValueOnce(new Error('write rejected'));
    await expect(service.writeTag(mockSession, { id: 't', nodeId: 'ns=1;s=T' }, 1)).rejects.toThrow(
      'write rejected',
    );
  });

  // ------------------------------------------------------------
  // disconnect / validation
  // ------------------------------------------------------------

  it('TC-OPCUA-030: should close the real session and clear connection state', async () => {
    await service.connect(makeDevice());

    await service.disconnect(mockSession);

    expect(mockSession.close).toHaveBeenCalledTimes(1);
    expect(service.isConnected('session-001')).toBe(false);
    expect(service.getTrackedClients().size).toBe(0);
  });

  it('TC-OPCUA-031: should validate endpoint, security mode and policy', async () => {
    const invalid = await service.validateChannelConfig({
      endpointUrl: 'http://localhost',
      securityMode: 'Invalid',
      securityPolicy: 'None',
    });

    expect(invalid.valid).toBe(false);
    expect(invalid.errors.map((error) => error.field)).toEqual([
      'endpointUrl',
      'securityMode',
      'securityPolicy',
    ]);
  });

  it('TC-OPCUA-032: should reject a non-None security mode with the None policy', async () => {
    const result = await service.validateChannelConfig({
      endpointUrl: 'opc.tcp://localhost:4840',
      securityMode: 'Sign',
      securityPolicy: 'None',
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.field === 'securityPolicy')).toBe(true);
  });
});
