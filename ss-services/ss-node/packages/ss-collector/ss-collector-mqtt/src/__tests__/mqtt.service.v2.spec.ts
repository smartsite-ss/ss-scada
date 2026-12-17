// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('mqtt', () => ({ connectAsync: jest.fn() }));

jest.mock('@ss-node/ss-collector-sdk', () => {
  const base = jest.requireActual('../../../ss-collector-sdk/src/base-collector.service');
  const validator = jest.requireActual('../../../ss-collector-sdk/src/config-validator.util');
  const jsonPath = jest.requireActual('../../../ss-collector-sdk/src/jsonpath.util');
  return {
    BaseCollectorService: base.BaseCollectorService,
    ConfigValidator: validator.ConfigValidator,
    JsonPathUtil: jsonPath.JsonPathUtil,
    CollectorPlugin: () => () => undefined,
    PluginCategory: { INDUSTRIAL_BUS: 'industrial_bus', IOT: 'iot', CUSTOM: 'custom' },
  };
});

import { EventEmitter } from 'events';
import { Logger } from '@nestjs/common';
import * as mqtt from 'mqtt';
import { MqttService } from '../mqtt.service.v2';

const connectAsync = mqtt.connectAsync as unknown as jest.Mock;

class TestMqttService extends MqttService {
  getTrackedClients(): ReadonlyMap<string, { client: any; connectedAt: Date }> {
    return this.getClientEntries();
  }
}

describe('MqttService (v2)', () => {
  let service: TestMqttService;
  let mockClient: any;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'debug').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();

    mockClient = new EventEmitter();
    Object.assign(mockClient, {
      connected: true,
      subscribe: jest.fn((_topic: string, _options: any, callback?: Function) => {
        if (callback) callback(null);
      }),
      subscribeAsync: jest.fn().mockResolvedValue(undefined),
      unsubscribe: jest.fn(),
      unsubscribeAsync: jest.fn().mockResolvedValue(undefined),
      publish: jest.fn((_topic: string, _payload: string, _options: any, callback?: Function) => {
        if (callback) callback(null);
      }),
      publishAsync: jest.fn().mockResolvedValue(undefined),
      end: jest.fn().mockResolvedValue(undefined),
    });
    connectAsync.mockResolvedValue(mockClient);
    service = new TestMqttService();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ------------------------------------------------------------
  // connect
  // ------------------------------------------------------------

  it('TC-MQTT-001: should track the real mqtt client and return a connection handle', async () => {
    const result = await service.connect({
      id: 'device-001',
      host: 'broker.local',
      port: 1884,
      protocol: 'mqtt',
    });

    expect(connectAsync).toHaveBeenCalledTimes(1);
    expect(connectAsync).toHaveBeenCalledWith(
      'mqtt://broker.local:1884',
      expect.objectContaining({
        clientId: 'ss-data-device-001',
        clean: true,
        keepalive: 60,
        reconnectPeriod: 5000,
        connectTimeout: 10000,
      }),
    );
    expect(result).toEqual({
      type: 'mqtt',
      clientId: 'device-001',
      config: expect.objectContaining({ host: 'broker.local', port: 1884 }),
    });
    expect(result).not.toBe(mockClient);
    expect(service.getTrackedClients().get('device-001')!.client).toBe(mockClient);
    expect(service.isConnected('device-001')).toBe(true);
  });

  it('TC-MQTT-002: should forward credentials and last-will options', async () => {
    await service.connect({
      id: 'device-002',
      host: 'broker.local',
      username: 'user',
      password: 'secret',
      will: { topic: 'offline', payload: 'gone', qos: 1, retain: true },
    });

    const options = connectAsync.mock.calls[0][1];
    expect(options).toEqual(
      expect.objectContaining({
        username: 'user',
        password: 'secret',
        will: { topic: 'offline', payload: 'gone', qos: 1, retain: true },
      }),
    );
  });

  it('TC-MQTT-003: should propagate broker connection failures', async () => {
    connectAsync.mockRejectedValueOnce(new Error('broker down'));

    await expect(service.connect({ id: 'device-003', host: 'broker.local' })).rejects.toThrow(
      'broker down',
    );
    expect(service.getTrackedClients().size).toBe(0);
  });

  it('TC-MQTT-004: should mark the client disconnected when an error event arrives', async () => {
    await service.connect({ id: 'device-004', host: 'broker.local' });

    mockClient.emit('error', new Error('socket reset'));

    expect(service.isConnected('device-004')).toBe(false);
    expect(service.getTrackedClients().get('device-004')).toBeUndefined();
  });

  // ------------------------------------------------------------
  // subscribe / publish / message handling
  // ------------------------------------------------------------

  it('TC-MQTT-010: should subscribe with the requested QoS and route messages to the callback', async () => {
    await service.connect({ id: 'device-010', host: 'broker.local' });
    const handler = jest.fn();
    await service.subscribe(mockClient, 'sensors/temp', handler, { qos: 2 });

    expect(mockClient.subscribeAsync).toHaveBeenCalledWith('sensors/temp', { qos: 2 });
    mockClient.emit('message', 'sensors/temp', Buffer.from('21'));

    expect(handler).toHaveBeenCalledWith('sensors/temp', Buffer.from('21'));
  });

  it('TC-MQTT-011: should reject subscribe and publish when the client is disconnected', async () => {
    mockClient.connected = false;

    await expect(service.subscribe(mockClient, 'a', jest.fn())).rejects.toThrow(
      'MQTT client not connected',
    );
    await expect(service.publish(mockClient, 'a', 'value')).rejects.toThrow(
      'MQTT client not connected',
    );
    expect(mockClient.subscribeAsync).not.toHaveBeenCalled();
    expect(mockClient.publishAsync).not.toHaveBeenCalled();
  });

  it('TC-MQTT-012: should publish strings as-is and objects as JSON', async () => {
    await service.connect({ id: 'device-012', host: 'broker.local' });

    await service.publish(mockClient, 'raw', 'hello', { qos: 1, retain: true });
    await service.publish(mockClient, 'json', { temperature: 22 });

    expect(mockClient.publishAsync).toHaveBeenNthCalledWith(1, 'raw', 'hello', {
      qos: 1,
      retain: true,
    });
    expect(mockClient.publishAsync).toHaveBeenNthCalledWith(
      2,
      'json',
      JSON.stringify({ temperature: 22 }),
      { qos: 1, retain: false },
    );
  });

  it('TC-MQTT-013: should propagate publish failures', async () => {
    await service.connect({ id: 'device-013', host: 'broker.local' });
    mockClient.publishAsync.mockRejectedValueOnce(new Error('publish failed'));

    await expect(service.publish(mockClient, 'a', 'b')).rejects.toThrow('publish failed');
  });

  it('TC-MQTT-014: should write a tag by publishing a write action', async () => {
    await service.connect({ id: 'device-014', host: 'broker.local' });

    await service.writeTag(mockClient, { id: 'setpoint', topic: 'devices/set', qos: 1 }, 37);

    const [topic, payload, options] = mockClient.publishAsync.mock.calls[0];
    expect(topic).toBe('devices/set');
    expect(options).toEqual({ qos: 1 });
    expect(JSON.parse(payload)).toEqual(
      expect.objectContaining({ action: 'write', tagId: 'setpoint', value: 37 }),
    );
  });

  // ------------------------------------------------------------
  // request/response reads and message extraction
  // ------------------------------------------------------------

  it('TC-MQTT-020: should subscribe to a response topic and resolve a tag read', async () => {
    await service.connect({ id: 'device-020', host: 'broker.local' });

    const readPromise = service.readTag(mockClient, {
      id: 'temperature',
      topic: 'devices/read',
      qos: 1,
    });
    const responseTopic = mockClient.subscribe.mock.calls[0][0] as string;
    expect(responseTopic).toContain('devices/read/response/');
    mockClient.emit(
      'message',
      responseTopic,
      Buffer.from(JSON.stringify({ value: 42, timestamp: 1700000000000 })),
    );

    const result = await readPromise;
    expect(result).toEqual(
      expect.objectContaining({ tagId: 'temperature', value: 42, quality: 'good' }),
    );
    expect(mockClient.unsubscribe).toHaveBeenCalledWith(responseTopic);
  });

  it('TC-MQTT-021: should extract values with jsonPath from a read response', async () => {
    await service.connect({ id: 'device-021', host: 'broker.local' });

    const readPromise = service.readTag(mockClient, {
      id: 'nested',
      topic: 'devices/read',
      jsonPath: '$.sensors[0].value',
    });
    const responseTopic = mockClient.subscribe.mock.calls[0][0] as string;
    mockClient.emit('message', responseTopic, Buffer.from('{"sensors":[{"value":9}]}'));

    const result = await readPromise;
    expect(result.value).toBe(9);
  });

  it('TC-MQTT-022: should report bad quality when a tag has no topic', async () => {
    await expect(service.readTag(mockClient, { id: 'no-topic' })).rejects.toThrow(
      'Topic not specified for tag no-topic',
    );
    await expect(service.writeTag(mockClient, { id: 'no-topic' }, 1)).rejects.toThrow(
      'Topic not specified for tag no-topic',
    );
  });

  it('TC-MQTT-023: should return bad-quality read results when subscribing fails', async () => {
    await service.connect({ id: 'device-023', host: 'broker.local' });
    mockClient.subscribe = jest.fn((_topic: string, _options: any, callback: Function) =>
      callback(new Error('subscribe failed')),
    );

    const result = await service.readTag(mockClient, { id: 'tag', topic: 'devices/read' });

    expect(result.quality).toBe('bad');
    expect(result.error).toBe('subscribe failed');
  });

  it('TC-MQTT-024: should extract multiple jsonPath tags from one message and flag missing paths', async () => {
    const results = service.processMessage(
      [
        { id: 't1', jsonPath: '$.a' },
        { id: 't2', jsonPath: '$.missing' },
        { id: 't3' },
      ] as any,
      'sensors',
      Buffer.from('{"a":1}'),
    );

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual(expect.objectContaining({ tagId: 't1', value: 1, quality: 'good' }));
    expect(results[1]).toEqual(
      expect.objectContaining({ tagId: 't2', value: undefined, quality: 'bad' }),
    );
    expect(results[1].error).toContain("JSONPath '$.missing' not found");
  });

  it('TC-MQTT-025: should flag jsonPath tags when the message is not JSON', async () => {
    const results = service.processMessage(
      [{ id: 't1', jsonPath: '$.a' }] as any,
      'sensors',
      Buffer.from('plain-text'),
    );

    expect(results).toHaveLength(1);
    expect(results[0].quality).toBe('bad');
    expect(results[0].error).toContain('Message is not valid JSON');
  });

  it('TC-MQTT-026: should validate broker URL, port and QoS', async () => {
    const result = await service.validateChannelConfig({
      host: 'broker.local',
      port: 70000,
      qos: 5,
    });

    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.field)).toEqual(['host', 'port', 'qos']);
  });

  it('TC-MQTT-027: should end the real client and clear state on disconnect', async () => {
    await service.connect({ id: 'device-027', host: 'broker.local' });

    await service.disconnect(mockClient);

    expect(mockClient.end).toHaveBeenCalledTimes(1);
    expect(service.isConnected('device-027')).toBe(false);
    expect(service.getTrackedClients().size).toBe(0);
  });
});
