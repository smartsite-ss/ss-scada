// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('../websocket.gateway', () => ({ ScadaWebSocketGateway: class {} }));
jest.mock('../connection-monitor.service', () => ({ ConnectionMonitorService: class {} }));
jest.mock('../connection-limiter.service', () => ({ ConnectionLimiterService: class {} }));
jest.mock('../websocket-metrics.service', () => ({ WebSocketMetricsService: class {} }));

import { WebSocketAdminController } from '../websocket-admin.controller';

describe('WebSocketAdminController', () => {
  let controller: WebSocketAdminController;
  let mockGateway: any;
  let mockMonitor: any;
  let mockLimiter: any;
  let mockMetrics: any;

  beforeEach(() => {
    mockGateway = {
      forceDisconnect: jest.fn(),
      getMetrics: jest.fn().mockReturnValue({ connectedClients: 3 }),
    };
    mockMonitor = {
      getStats: jest.fn().mockReturnValue({ totalConnections: 4 }),
      getAllSnapshots: jest.fn().mockReturnValue([]),
    };
    mockLimiter = {
      getStats: jest.fn().mockReturnValue({ rejected: 1 }),
      checkIdleConnections: jest.fn().mockReturnValue([]),
      getConfig: jest.fn().mockReturnValue({ maxConnections: 1000 }),
      updateConfig: jest.fn(),
    };
    mockMetrics = {
      getSnapshot: jest.fn().mockReturnValue({ messagesSent: 42 }),
    };
    controller = new WebSocketAdminController(
      mockGateway,
      mockMonitor,
      mockLimiter,
      mockMetrics,
    );
  });

  it('aggregates metrics, monitor, limiter and gateway into the overview', () => {
    expect(controller.getOverview()).toEqual({
      metrics: { messagesSent: 42 },
      monitor: { totalConnections: 4 },
      limiter: { rejected: 1 },
      gateway: { connectedClients: 3 },
    });
  });

  it('returns an empty connection list with total 0 when no snapshots exist', () => {
    expect(controller.getConnections()).toEqual({ total: 0, connections: [] });
  });

  it('returns total matching the snapshot count', () => {
    mockMonitor.getAllSnapshots.mockReturnValue([
      { socketId: 's1', userId: 'u1' },
      { socketId: 's2', userId: 'u2' },
    ]);
    const result = controller.getConnections();
    expect(result.total).toBe(2);
    expect(result.connections).toHaveLength(2);
  });

  it('reports success=true when force disconnect succeeds', () => {
    mockGateway.forceDisconnect.mockReturnValue(true);
    expect(controller.forceDisconnect('s-1')).toEqual({ success: true, socketId: 's-1' });
    expect(mockGateway.forceDisconnect).toHaveBeenCalledWith('s-1');
  });

  it('reports success=false for an unknown socketId', () => {
    mockGateway.forceDisconnect.mockReturnValue(false);
    expect(controller.forceDisconnect('missing')).toEqual({ success: false, socketId: 'missing' });
  });

  it('cleans up all idle connections that can be disconnected', () => {
    mockLimiter.checkIdleConnections.mockReturnValue(['s1', 's2']);
    mockGateway.forceDisconnect.mockReturnValueOnce(true).mockReturnValueOnce(true);
    expect(controller.cleanupIdle()).toEqual({ cleaned: 2, total: 2 });
    expect(mockGateway.forceDisconnect).toHaveBeenCalledTimes(2);
  });

  it('cleans only the idle connections that forceDisconnect accepts', () => {
    mockLimiter.checkIdleConnections.mockReturnValue(['s1', 's2', 's3']);
    mockGateway.forceDisconnect
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    expect(controller.cleanupIdle()).toEqual({ cleaned: 2, total: 3 });
  });

  it('returns zero counts when there are no idle connections', () => {
    mockLimiter.checkIdleConnections.mockReturnValue([]);
    expect(controller.cleanupIdle()).toEqual({ cleaned: 0, total: 0 });
    expect(mockGateway.forceDisconnect).not.toHaveBeenCalled();
  });

  it('returns the current limiter config', () => {
    expect(controller.getConfig()).toEqual({ maxConnections: 1000 });
  });

  it('applies a partial config update and returns the merged config', () => {
    const body = { maxConnections: 500 };
    mockLimiter.updateConfig.mockImplementation((partial: any) => {
      mockLimiter.getConfig.mockReturnValue({ maxConnections: partial.maxConnections });
    });
    expect(controller.updateConfig(body)).toEqual({ maxConnections: 500 });
    expect(mockLimiter.updateConfig).toHaveBeenCalledWith(body);
  });

  it('tolerates an empty config update payload', () => {
    controller.updateConfig({});
    expect(mockLimiter.updateConfig).toHaveBeenCalledWith({});
    expect(mockLimiter.getConfig).toHaveBeenCalled();
  });
});
