// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('express', () => {
  const state: { routes: Record<string, Function>; app: any; json: jest.Mock } = {
    routes: {},
    app: null,
    json: jest.fn(() => 'json-middleware'),
  };
  const expressFn: any = jest.fn(() => {
    const routes: Record<string, Function> = {};
    const app = {
      use: jest.fn(),
      post: jest.fn((p: string, h: Function) => {
        routes[p] = h;
      }),
      get: jest.fn((p: string, h: Function) => {
        routes[p] = h;
      }),
      listen: jest.fn((_port: number, cb?: () => void) => {
        if (cb) cb();
      }),
    };
    state.routes = routes;
    state.app = app;
    return app;
  });
  expressFn.json = state.json;
  expressFn.__state = state;
  return expressFn;
});

import { PluginDevServer } from '../plugin-dev-server';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const expressMock = require('express');

function makeRes() {
  const res: any = {
    status: jest.fn(() => res),
    json: jest.fn(() => res),
  };
  return res;
}

describe('PluginDevServer', () => {
  let adapter: any;
  let server: PluginDevServer;
  let routes: Record<string, Function>;
  let app: any;

  beforeEach(() => {
    adapter = {
      connect: jest.fn(),
      disconnect: jest.fn().mockResolvedValue(undefined),
      readTag: jest.fn(),
      writeTag: jest.fn().mockResolvedValue(undefined),
      getConnectionStatus: jest.fn(),
      isConnected: jest.fn(),
    };
    expressMock.mockClear();
    server = new PluginDevServer(adapter, 5199);
  });

  async function startServer() {
    await server.start();
    routes = expressMock.__state.routes;
    app = expressMock.__state.app;
  }

  describe('start', () => {
    it('registers json middleware and all debug routes on the configured port', async () => {
      await startServer();

      expect(expressMock).toHaveBeenCalledTimes(1);
      expect(app.use).toHaveBeenCalledWith('json-middleware');
      expect(app.listen).toHaveBeenCalledWith(5199, expect.any(Function));
      expect(Object.keys(routes).sort()).toEqual(
        [
          '/debug/connect',
          '/debug/read',
          '/debug/write',
          '/debug/stress-test',
          '/debug/disconnect',
          '/debug/status',
        ].sort(),
      );
    });

    it('defaults to port 5101 when no port is given', async () => {
      const defaultServer = new PluginDevServer(adapter);
      await defaultServer.start();
      expect(expressMock.__state.app.listen).toHaveBeenCalledWith(5101, expect.any(Function));
    });
  });

  describe('/debug/connect', () => {
    beforeEach(startServer);

    it('connects using the request body and stores the client by id', async () => {
      const client = { id: 'client-1' };
      adapter.connect.mockResolvedValue(client);
      const res = makeRes();

      await routes['/debug/connect']({ body: { id: 'dev-1', host: '10.0.0.1' } }, res);

      expect(adapter.connect).toHaveBeenCalledWith({ id: 'dev-1', host: '10.0.0.1' });
      expect(res.json).toHaveBeenCalledWith({ status: 'connected', deviceId: 'dev-1' });

      const statusRes = makeRes();
      routes['/debug/status']({}, statusRes);
      expect(statusRes.json).toHaveBeenCalledWith({
        activeConnections: 1,
        deviceIds: ['dev-1'],
      });
    });

    it('uses deviceId or debug-device as the active connection key', async () => {
      adapter.connect.mockResolvedValue({});
      const res1 = makeRes();
      await routes['/debug/connect']({ body: { deviceId: 'dev-2' } }, res1);
      expect(res1.json).toHaveBeenCalledWith({ status: 'connected', deviceId: 'dev-2' });

      const res2 = makeRes();
      await routes['/debug/connect']({ body: {} }, res2);
      expect(res2.json).toHaveBeenCalledWith({ status: 'connected', deviceId: 'debug-device' });
    });

    it('returns 500 with the error text when connect fails', async () => {
      adapter.connect.mockRejectedValue(new Error('connection refused'));
      const res = makeRes();

      await routes['/debug/connect']({ body: { id: 'dev-1' } }, res);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({ error: 'Error: connection refused' });
    });
  });

  describe('/debug/read and /debug/write', () => {
    let client: any;

    beforeEach(async () => {
      await startServer();
      client = { id: 'client-1' };
      adapter.connect.mockResolvedValue(client);
      await routes['/debug/connect']({ body: { id: 'dev-1' } }, makeRes());
    });

    it('returns 400 when reading from an unconnected device', async () => {
      const res = makeRes();
      await routes['/debug/read']({ body: { deviceId: 'other', tagConfig: { id: 't1' } } }, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'Device not connected' });
      expect(adapter.readTag).not.toHaveBeenCalled();
    });

    it('reads a tag via the stored client and returns the result', async () => {
      const tagResult = { tagId: 't1', value: 42, quality: 'good' };
      adapter.readTag.mockResolvedValue(tagResult);
      const res = makeRes();

      await routes['/debug/read'](
        { body: { deviceId: 'dev-1', tagConfig: { id: 't1', address: '40001' } } },
        res,
      );

      expect(adapter.readTag).toHaveBeenCalledWith(client, { id: 't1', address: '40001' });
      expect(res.json).toHaveBeenCalledWith(tagResult);
    });

    it('returns 500 when reading throws', async () => {
      adapter.readTag.mockRejectedValue(new Error('read timeout'));
      const res = makeRes();
      await routes['/debug/read']({ body: { deviceId: 'dev-1', tagConfig: {} } }, res);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({ error: 'Error: read timeout' });
    });

    it('returns 400 when writing to an unconnected device', async () => {
      const res = makeRes();
      await routes['/debug/write'](
        { body: { deviceId: 'unknown', tagConfig: { id: 't1' }, value: 1 } },
        res,
      );
      expect(res.status).toHaveBeenCalledWith(400);
      expect(adapter.writeTag).not.toHaveBeenCalled();
    });

    it('writes a tag value via the stored client', async () => {
      const res = makeRes();
      await routes['/debug/write'](
        { body: { deviceId: 'dev-1', tagConfig: { id: 't1' }, value: 99 } },
        res,
      );
      expect(adapter.writeTag).toHaveBeenCalledWith(client, { id: 't1' }, 99);
      expect(res.json).toHaveBeenCalledWith({ status: 'written' });
    });

    it('returns 500 when writing throws', async () => {
      adapter.writeTag.mockRejectedValue(new Error('write denied'));
      const res = makeRes();
      await routes['/debug/write'](
        { body: { deviceId: 'dev-1', tagConfig: { id: 't1' }, value: 1 } },
        res,
      );
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({ error: 'Error: write denied' });
    });
  });

  describe('/debug/disconnect and /debug/status', () => {
    beforeEach(startServer);

    it('returns disconnected even when the device was never connected', async () => {
      const res = makeRes();
      await routes['/debug/disconnect']({ body: { deviceId: 'ghost' } }, res);
      expect(adapter.disconnect).not.toHaveBeenCalled();
      expect(res.json).toHaveBeenCalledWith({ status: 'disconnected' });
    });

    it('disconnects a connected device and removes it from active clients', async () => {
      const client = { id: 'c' };
      adapter.connect.mockResolvedValue(client);
      await routes['/debug/connect']({ body: { id: 'dev-1' } }, makeRes());

      const res = makeRes();
      await routes['/debug/disconnect']({ body: { deviceId: 'dev-1' } }, res);

      expect(adapter.disconnect).toHaveBeenCalledWith(client);
      expect(res.json).toHaveBeenCalledWith({ status: 'disconnected' });

      const statusRes = makeRes();
      routes['/debug/status']({}, statusRes);
      expect(statusRes.json).toHaveBeenCalledWith({ activeConnections: 0, deviceIds: [] });
    });

    it('returns 500 when disconnect throws', async () => {
      adapter.connect.mockResolvedValue({});
      await routes['/debug/connect']({ body: { id: 'dev-1' } }, makeRes());
      adapter.disconnect.mockRejectedValue(new Error('close failed'));

      const res = makeRes();
      await routes['/debug/disconnect']({ body: { deviceId: 'dev-1' } }, res);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({ error: 'Error: close failed' });
    });

    it('reports active connection count and ids in status', async () => {
      adapter.connect.mockResolvedValue({});
      await routes['/debug/connect']({ body: { id: 'd1' } }, makeRes());
      await routes['/debug/connect']({ body: { id: 'd2' } }, makeRes());

      const res = makeRes();
      routes['/debug/status']({}, res);
      expect(res.json).toHaveBeenCalledWith({
        activeConnections: 2,
        deviceIds: ['d1', 'd2'],
      });
    });
  });

  describe('/debug/stress-test', () => {
    beforeAll(() => {
      jest.useRealTimers();
    });

    afterAll(() => {
      jest.useFakeTimers();
    });

    beforeEach(startServer);

    it('returns 400 when device is not connected', async () => {
      const res = makeRes();
      await routes['/debug/stress-test'](
        { body: { deviceId: 'missing', tagConfigs: [{ id: 't1' }], duration: 1, interval: 1 } },
        res,
      );
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'Device not connected' });
    });

    it('runs repeated reads and summarizes success metrics', async () => {
      const client = { id: 'c' };
      adapter.connect.mockResolvedValue(client);
      await routes['/debug/connect']({ body: { id: 'dev-1' } }, makeRes());
      adapter.readTag.mockResolvedValue({ value: 7, quality: 'good' });

      const res = makeRes();
      await routes['/debug/stress-test'](
        {
          body: {
            deviceId: 'dev-1',
            tagConfigs: [{ id: 't1' }, { tagId: 't2' }],
            duration: 25,
            interval: 10,
          },
        },
        res,
      );

      const payload = res.json.mock.calls[0][0];
      expect(payload.totalRequests).toBeGreaterThanOrEqual(2);
      expect(payload.errorCount).toBe(0);
      expect(payload.successCount).toBe(payload.totalRequests);
      expect(payload.avgLatency).toBeGreaterThanOrEqual(0);
      expect(payload.results.length).toBeLessThanOrEqual(100);
      expect(payload.results[0]).toEqual(
        expect.objectContaining({ tagId: 't1', value: 7, quality: 'good' }),
      );
      expect(payload.results[1]).toEqual(
        expect.objectContaining({ tagId: 't2', value: 7, quality: 'good' }),
      );
    });

    it('counts failed reads as errors and records error entries', async () => {
      const client = { id: 'c' };
      adapter.connect.mockResolvedValue(client);
      await routes['/debug/connect']({ body: { id: 'dev-1' } }, makeRes());
      adapter.readTag.mockRejectedValue(new Error('read failed'));

      const res = makeRes();
      await routes['/debug/stress-test'](
        {
          body: {
            deviceId: 'dev-1',
            tagConfigs: [{ tagId: 't-bad' }],
            duration: 25,
            interval: 10,
          },
        },
        res,
      );

      const payload = res.json.mock.calls[0][0];
      expect(payload.totalRequests).toBeGreaterThanOrEqual(1);
      expect(payload.successCount).toBe(0);
      expect(payload.errorCount).toBe(payload.totalRequests);
      expect(payload.results[0]).toEqual({
        tagId: 't-bad',
        error: 'Error: read failed',
        elapsed: 0,
      });
    });

    it('limits returned result entries to the first 100 while keeping full totals', async () => {
      const client = { id: 'c' };
      adapter.connect.mockResolvedValue(client);
      await routes['/debug/connect']({ body: { id: 'dev-1' } }, makeRes());
      adapter.readTag.mockResolvedValue({ value: 1, quality: 'good' });

      const tagConfigs = Array.from({ length: 105 }, (_, i) => ({ id: `t${i}` }));
      const res = makeRes();
      await routes['/debug/stress-test'](
        { body: { deviceId: 'dev-1', tagConfigs, duration: 25, interval: 50 } },
        res,
      );

      const payload = res.json.mock.calls[0][0];
      expect(payload.totalRequests).toBeGreaterThanOrEqual(105);
      expect(payload.results).toHaveLength(100);
      expect(payload.throughput).toBeGreaterThanOrEqual(0);
    });

    it('returns zero totals when tagConfigs is empty', async () => {
      adapter.connect.mockResolvedValue({});
      await routes['/debug/connect']({ body: { id: 'dev-1' } }, makeRes());

      const res = makeRes();
      await routes['/debug/stress-test'](
        { body: { deviceId: 'dev-1', tagConfigs: [], duration: 25, interval: 50 } },
        res,
      );

      const payload = res.json.mock.calls[0][0];
      expect(payload.totalRequests).toBe(0);
      expect(payload.successCount).toBe(0);
      expect(payload.avgLatency).toBe(0);
      expect(payload.results).toEqual([]);
    });
  });
});
