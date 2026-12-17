// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { DeviceGateway } from '../device.gateway';

describe('DeviceGateway', () => {
  let gateway: DeviceGateway;
  let mockSocket: { id: string; join: jest.Mock; leave: jest.Mock };
  let mockRoom: { emit: jest.Mock };
  let mockServer: { to: jest.Mock };
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();

    mockSocket = {
      id: 'client-abc',
      join: jest.fn(),
      leave: jest.fn(),
    };
    mockRoom = { emit: jest.fn() };
    mockServer = { to: jest.fn().mockReturnValue(mockRoom) };

    gateway = new DeviceGateway();
    gateway.server = mockServer as unknown as Server;
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  // ──────── lifecycle ────────
  it('TC-DEV-GW-001: afterInit should log initialization', () => {
    gateway.afterInit(mockServer as unknown as Server);

    expect(logSpy).toHaveBeenCalledWith('Device WebSocket Gateway initialized');
  });

  it('TC-DEV-GW-002: handleConnection should log the connected client id', () => {
    gateway.handleConnection(mockSocket as unknown as Socket);

    expect(logSpy).toHaveBeenCalledWith('Client connected: client-abc');
  });

  it('TC-DEV-GW-003: handleDisconnect should log the disconnected client id', () => {
    gateway.handleDisconnect(mockSocket as unknown as Socket);

    expect(logSpy).toHaveBeenCalledWith('Client disconnected: client-abc');
  });

  // ──────── subscription ────────
  it('TC-DEV-GW-010: handleSubscribeDevice should join the device room', () => {
    gateway.handleSubscribeDevice(mockSocket as unknown as Socket, 'device-001');

    expect(mockSocket.join).toHaveBeenCalledTimes(1);
    expect(mockSocket.join).toHaveBeenCalledWith('device:device-001');
    expect(logSpy).toHaveBeenCalledWith('Client client-abc subscribed to device:device-001');
  });

  it('TC-DEV-GW-011: handleUnsubscribeDevice should leave the device room', () => {
    gateway.handleUnsubscribeDevice(mockSocket as unknown as Socket, 'device-001');

    expect(mockSocket.leave).toHaveBeenCalledTimes(1);
    expect(mockSocket.leave).toHaveBeenCalledWith('device:device-001');
  });

  it('TC-DEV-GW-012: handleSubscribeDevice with an empty device id should still join a room', () => {
    gateway.handleSubscribeDevice(mockSocket as unknown as Socket, '');

    expect(mockSocket.join).toHaveBeenCalledWith('device:');
  });

  // ──────── broadcast ────────
  it('TC-DEV-GW-020: pushDeviceStatus should emit statusChange to the device room', () => {
    const event = {
      fromStatus: 'online',
      toStatus: 'offline',
      timestamp: '2026-01-01T00:00:00.000Z',
    };

    gateway.pushDeviceStatus('device-001', event);

    expect(mockServer.to).toHaveBeenCalledWith('device:device-001');
    expect(mockRoom.emit).toHaveBeenCalledWith('device:statusChange', {
      deviceId: 'device-001',
      ...event,
    });
  });

  it('TC-DEV-GW-021: pushDeviceStatus should include errorMessage when provided', () => {
    gateway.pushDeviceStatus('device-001', {
      fromStatus: 'online',
      toStatus: 'error',
      timestamp: '2026-01-01T00:00:00.000Z',
      errorMessage: 'connection lost',
    });

    expect(mockRoom.emit).toHaveBeenCalledWith('device:statusChange', {
      deviceId: 'device-001',
      fromStatus: 'online',
      toStatus: 'error',
      timestamp: '2026-01-01T00:00:00.000Z',
      errorMessage: 'connection lost',
    });
  });

  it('TC-DEV-GW-022: pushTagValue should emit tagUpdate to the device room', () => {
    const timestamp = new Date('2026-01-01T00:00:00.000Z');

    gateway.pushTagValue('device-001', 'tag-001', 42.5, 'good', timestamp);

    expect(mockServer.to).toHaveBeenCalledWith('device:device-001');
    expect(mockRoom.emit).toHaveBeenCalledWith('device:tagUpdate', {
      tagId: 'tag-001',
      value: 42.5,
      quality: 'good',
      timestamp,
    });
  });

  it('TC-DEV-GW-023: pushTagValue should preserve falsy values such as zero', () => {
    gateway.pushTagValue('device-001', 'tag-001', 0, 'good', new Date(0));

    expect(mockRoom.emit).toHaveBeenCalledWith('device:tagUpdate', {
      tagId: 'tag-001',
      value: 0,
      quality: 'good',
      timestamp: new Date(0),
    });
  });

  // ──────── error / boundary ────────
  it('TC-DEV-GW-030: pushDeviceStatus should throw when the server is not initialized', () => {
    gateway.server = undefined as unknown as Server;

    expect(() =>
      gateway.pushDeviceStatus('device-001', {
        fromStatus: 'online',
        toStatus: 'offline',
        timestamp: '2026-01-01T00:00:00.000Z',
      }),
    ).toThrow();
  });

  it('TC-DEV-GW-031: broadcast to different device ids should use distinct rooms', () => {
    gateway.pushTagValue('device-001', 'tag-001', 1, 'good', new Date(0));
    gateway.pushTagValue('device-002', 'tag-002', 2, 'good', new Date(0));

    expect(mockServer.to).toHaveBeenNthCalledWith(1, 'device:device-001');
    expect(mockServer.to).toHaveBeenNthCalledWith(2, 'device:device-002');
    expect(mockRoom.emit).toHaveBeenCalledTimes(2);
  });
});
