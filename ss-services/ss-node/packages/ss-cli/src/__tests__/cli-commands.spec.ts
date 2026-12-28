// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('../commands/device-create-wizard', () => ({
  runDeviceCreateWizard: jest.fn(),
}));

import { ApiError } from '../core/ApiClient';
import { registerCommands as registerProject } from '../commands/project-commands';
import { registerCommands as registerDevice } from '../commands/device-commands';
import { registerCommands as registerData } from '../commands/data-commands';
import { registerCommands as registerAlarm } from '../commands/alarm-commands';
import { registerCommands as registerCollector } from '../commands/collector-commands';
import { registerCommands as registerSystem } from '../commands/system-commands';
import { runDeviceCreateWizard } from '../commands/device-create-wizard';

class FakeCommand {
  commands = new Map<string, FakeCommand>();
  descriptionText = '';
  requiredOptions: string[] = [];
  optionalOptions: string[] = [];
  actionHandler: ((options?: any) => any) | undefined;

  constructor(public cmdName: string) {}

  command(name: string): FakeCommand {
    const child = new FakeCommand(name);
    this.commands.set(name, child);
    return child;
  }

  description(d: string): this {
    this.descriptionText = d;
    return this;
  }

  requiredOption(flags: string): this {
    this.requiredOptions.push(flags);
    return this;
  }

  option(flags: string): this {
    this.optionalOptions.push(flags);
    return this;
  }

  action(fn: (options?: any) => any): this {
    this.actionHandler = fn;
    return this;
  }
}

function setup(apiClient: any, register: (parser: any) => void) {
  const root = new FakeCommand('root');
  const parser = {
    getProgram: jest.fn(() => root),
    createApiClient: jest.fn(() => apiClient),
  };
  register(parser);
  return { root, parser };
}

describe('ss-cli command handlers', () => {
  let apiClient: any;
  let exitSpy: jest.SpyInstance;

  beforeEach(() => {
    apiClient = { get: jest.fn(), post: jest.fn() };
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(console, 'table').mockImplementation(() => undefined);
    exitSpy = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as any);
    process.exitCode = undefined as any;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.exitCode = undefined as any;
  });

  describe('project commands', () => {
    it('registers project list and get with required id option', () => {
      const { root } = setup(apiClient, registerProject);
      const project = root.commands.get('project')!;
      expect(project.descriptionText).toBe('Project management commands');
      expect(project.commands.get('list')!.requiredOptions).toEqual([]);
      expect(project.commands.get('get')!.requiredOptions).toContain('--id <projectId>');
    });

    it('prints an empty message when project list is empty or malformed', async () => {
      const { root } = setup(apiClient, registerProject);
      const list = root.commands.get('project')!.commands.get('list')!;
      apiClient.get.mockResolvedValue({ data: [] });
      await list.actionHandler!();
      expect(console.log).toHaveBeenCalledWith('No projects found.');

      apiClient.get.mockResolvedValue({ foo: 'bar' });
      await list.actionHandler!();
      expect(console.log).toHaveBeenCalledTimes(2);
    });

    it('extracts nested lists, truncates long descriptions and applies status fallback', async () => {
      const { root } = setup(apiClient, registerProject);
      const list = root.commands.get('project')!.commands.get('list')!;
      apiClient.get.mockResolvedValue({
        data: {
          data: [
            { id: 'p1', name: 'Plant', description: 'x'.repeat(80), status: 'active' },
            { id: 'p2', name: 'NoDesc', description: 123 },
          ],
        },
      });

      await list.actionHandler!();

      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/projects');
      expect(console.log).toHaveBeenCalledWith('\nTotal: 2 project(s)\n');
      const rows = (console.table as jest.Mock).mock.calls[0][0];
      expect(rows[0]).toEqual({
        ID: 'p1',
        Name: 'Plant',
        Description: 'x'.repeat(50),
        Status: 'active',
      });
      expect(rows[1]).toEqual({ ID: 'p2', Name: 'NoDesc', Description: '-', Status: '-' });
    });

    it('requests project details by id', async () => {
      const { root } = setup(apiClient, registerProject);
      const cmd = root.commands.get('project')!.commands.get('get')!;
      apiClient.get.mockResolvedValue({ id: 'p1' });

      await cmd.actionHandler!({ id: 'p1' });

      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/projects/p1');
      expect(console.log).toHaveBeenCalledWith('\n--- Project Details ---');
    });

    it('handles ApiError and plain errors by setting exitCode', async () => {
      const { root } = setup(apiClient, registerProject);
      const cmd = root.commands.get('project')!.commands.get('list')!;

      apiClient.get.mockRejectedValue(new ApiError('server error', 500, '{"error":"x"}'));
      await cmd.actionHandler!();
      expect(console.error).toHaveBeenCalledWith('Failed to list projects: server error');
      expect(console.error).toHaveBeenCalledWith('  Status: 500');
      expect(process.exitCode).toBe(1);

      process.exitCode = undefined as any;
      apiClient.get.mockRejectedValue('raw failure');
      await cmd.actionHandler!();
      expect(console.error).toHaveBeenCalledWith('Failed to list projects: raw failure');
      expect(process.exitCode).toBe(1);
    });
  });

  describe('alarm commands', () => {
    it('applies severity and acknowledged query filters', async () => {
      const { root } = setup(apiClient, registerAlarm);
      const list = root.commands.get('alarm')!.commands.get('list')!;
      apiClient.get.mockResolvedValue([]);

      await list.actionHandler!({ project: 'p1', severity: 'warning', acknowledged: 'true' });

      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/v1/projects/p1/alarms?severity=warning&acknowledged=true',
      );
    });

    it('omits the query string when no filters are supplied', async () => {
      const { root } = setup(apiClient, registerAlarm);
      const list = root.commands.get('alarm')!.commands.get('list')!;
      apiClient.get.mockResolvedValue({ data: { data: [] } });

      await list.actionHandler!({ project: 'p1' });

      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/projects/p1/alarms');
      expect(console.log).toHaveBeenCalledWith('No alarms found.');
    });

    it('maps alarm row fields with fallback values', async () => {
      const { root } = setup(apiClient, registerAlarm);
      const list = root.commands.get('alarm')!.commands.get('list')!;
      apiClient.get.mockResolvedValue([
        { id: 'a1', ruleName: 'High', severity: 'critical', acknowledged: true },
        { id: 'a2', name: 'Low' },
      ]);

      await list.actionHandler!({ project: 'p1' });

      const rows = (console.table as jest.Mock).mock.calls[0][0];
      expect(rows[0]).toMatchObject({ ID: 'a1', Rule: 'High', Severity: 'critical', Status: 'acknowledged' });
      expect(rows[1]).toMatchObject({ ID: 'a2', Rule: 'Low', Severity: '-', Status: 'active' });
    });

    it('fetches a single alarm and acknowledges with optional reason', async () => {
      const { root } = setup(apiClient, registerAlarm);
      const getCmd = root.commands.get('alarm')!.commands.get('get')!;
      const ackCmd = root.commands.get('alarm')!.commands.get('ack')!;
      apiClient.get.mockResolvedValue({ id: 'a1' });
      apiClient.post.mockResolvedValue({ ok: true });

      await getCmd.actionHandler!({ project: 'p1', id: 'a1' });
      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/projects/p1/alarms/a1');

      await ackCmd.actionHandler!({ project: 'p1', id: 'a1', reason: 'checked' });
      expect(apiClient.post).toHaveBeenCalledWith('/api/v1/projects/p1/alarms/a1/ack', {
        reason: 'checked',
      });

      apiClient.post.mockResolvedValue({ ok: true });
      await ackCmd.actionHandler!({ project: 'p1', id: 'a1' });
      expect(apiClient.post).toHaveBeenLastCalledWith('/api/v1/projects/p1/alarms/a1/ack', {});
      expect(console.log).toHaveBeenCalledWith('Alarm acknowledged successfully.');
    });

    it('reports acknowledge failures and exits with code 1', async () => {
      const { root } = setup(apiClient, registerAlarm);
      const ackCmd = root.commands.get('alarm')!.commands.get('ack')!;
      apiClient.post.mockRejectedValue(new Error('forbidden'));

      await ackCmd.actionHandler!({ project: 'p1', id: 'a1' });

      expect(console.error).toHaveBeenCalledWith('Failed to acknowledge alarm: forbidden');
      expect(process.exitCode).toBe(1);
    });
  });

  describe('data commands', () => {
    it('builds the query string in tag/from/to order', async () => {
      const { root } = setup(apiClient, registerData);
      const query = root.commands.get('data')!.commands.get('query')!;
      apiClient.get.mockResolvedValue([]);

      await query.actionHandler!({
        project: 'p1',
        tag: 'temperature 1',
        from: '2026-01-01T00:00:00Z',
        to: 'now',
      });

      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/v1/projects/p1/data/query?tag=temperature+1&from=2026-01-01T00%3A00%3A00Z&to=now',
      );
    });

    it('prints data rows with field fallbacks', async () => {
      const { root } = setup(apiClient, registerData);
      const query = root.commands.get('data')!.commands.get('query')!;
      apiClient.get.mockResolvedValue({
        data: [
          { timestamp: '2026-01-01', tagName: 't1', value: 1, quality: 'good' },
          { _time: '2026-01-02' },
        ],
      });

      await query.actionHandler!({ project: 'p1', tag: 't1', from: 'a', to: 'b' });

      const rows = (console.table as jest.Mock).mock.calls[0][0];
      expect(rows[0]).toEqual({
        Time: '2026-01-01',
        Tag: 't1',
        Value: 1,
        Quality: 'good',
      });
      expect(rows[1]).toEqual({ Time: '2026-01-02', Tag: '-', Value: '-', Quality: '-' });
    });

    it('prints no data message and handles latest value requests', async () => {
      const { root } = setup(apiClient, registerData);
      const query = root.commands.get('data')!.commands.get('query')!;
      const latest = root.commands.get('data')!.commands.get('latest')!;

      apiClient.get.mockResolvedValue({});
      await query.actionHandler!({ project: 'p1', tag: 't', from: 'a', to: 'b' });
      expect(console.log).toHaveBeenCalledWith('No data points found.');

      apiClient.get.mockResolvedValue({ value: 42 });
      await latest.actionHandler!({ project: 'p1', tag: 't' });
      expect(apiClient.get).toHaveBeenLastCalledWith('/api/v1/projects/p1/data/latest?tag=t');
      expect(console.log).toHaveBeenCalledWith('\n--- Latest Value ---');
    });

    it('reports query failures', async () => {
      const { root } = setup(apiClient, registerData);
      const query = root.commands.get('data')!.commands.get('query')!;
      apiClient.get.mockRejectedValue(new ApiError('timeout', 504, 'gateway timeout'));

      await query.actionHandler!({ project: 'p1', tag: 't', from: 'a', to: 'b' });
      expect(console.error).toHaveBeenCalledWith('Failed to query data: timeout');
      expect(process.exitCode).toBe(1);
    });
  });

  describe('device commands', () => {
    it('registers all device subcommands and option flags', () => {
      const { root } = setup(apiClient, registerDevice);
      const device = root.commands.get('device')!;
      expect(Array.from(device.commands.keys()).sort()).toEqual(
        ['create-wizard', 'get', 'list', 'start', 'status', 'stop', 'test'].sort(),
      );
      expect(device.commands.get('list')!.optionalOptions).toContain('-p, --project <projectId>');
      expect(device.commands.get('start')!.requiredOptions).toEqual(
        expect.arrayContaining(['-p, --project <projectId>', '--id <deviceId>']),
      );
    });

    it('lists devices for an explicit project', async () => {
      const { root } = setup(apiClient, registerDevice);
      const list = root.commands.get('device')!.commands.get('list')!;
      apiClient.get.mockResolvedValue([
        {
          id: 'd1',
          deviceName: 'Pump',
          deviceCode: 'P1',
          driver: 'modbus',
          status: 'online',
          projectId: 'p1',
        },
      ]);

      await list.actionHandler!({ project: 'p1' });

      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/projects/p1/devices');
      const rows = (console.table as jest.Mock).mock.calls[0][0];
      expect(rows[0]).toMatchObject({
        ID: 'd1',
        Name: 'Pump',
        Code: 'P1',
        Driver: 'modbus',
        Status: 'online',
        Project: 'p1',
      });
    });

    it('prints no projects when listing devices without a project and none exist', async () => {
      const { root } = setup(apiClient, registerDevice);
      const list = root.commands.get('device')!.commands.get('list')!;
      apiClient.get.mockResolvedValue([]);

      await list.actionHandler!({});

      expect(console.log).toHaveBeenCalledWith('No projects found.');
    });

    it('aggregates devices across projects and ignores per-project failures', async () => {
      const { root } = setup(apiClient, registerDevice);
      const list = root.commands.get('device')!.commands.get('list')!;
      apiClient.get
        .mockResolvedValueOnce([
          { id: 'p1', name: 'Plant 1' },
          { id: 'p2', name: 'Plant 2' },
          { id: 'p3', name: 'Plant 3' },
        ])
        .mockResolvedValueOnce([{ id: 'd1', deviceName: 'Pump' }])
        .mockRejectedValueOnce(new Error('project offline'))
        .mockResolvedValueOnce([{ id: 'd3', deviceName: 'Valve' }]);

      await list.actionHandler!({});

      const rows = (console.table as jest.Mock).mock.calls[0][0];
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({ ID: 'd1', Project: 'Plant 1' });
      expect(rows[1]).toMatchObject({ ID: 'd3', Project: 'Plant 3' });
      expect(console.log).toHaveBeenCalledWith('\nTotal: 2 device(s)\n');
    });

    it('prints no devices message for an empty device list', async () => {
      const { root } = setup(apiClient, registerDevice);
      const list = root.commands.get('device')!.commands.get('list')!;
      apiClient.get.mockResolvedValue({ data: [] });

      await list.actionHandler!({ project: 'p1' });

      expect(console.log).toHaveBeenCalledWith('No devices found.');
    });

    it('calls the expected endpoints for get/start/stop/status/test', async () => {
      const { root } = setup(apiClient, registerDevice);
      const cmds = root.commands.get('device')!.commands;
      apiClient.get.mockResolvedValue({ ok: true });
      apiClient.post.mockResolvedValue({ ok: true });

      await cmds.get('get')!.actionHandler!({ project: 'p1', id: 'd1' });
      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/projects/p1/devices/d1');

      await cmds.get('start')!.actionHandler!({ project: 'p1', id: 'd1' });
      expect(apiClient.post).toHaveBeenCalledWith('/api/v1/projects/p1/devices/d1/start');

      await cmds.get('stop')!.actionHandler!({ project: 'p1', id: 'd1' });
      expect(apiClient.post).toHaveBeenCalledWith('/api/v1/projects/p1/devices/d1/stop');

      await cmds.get('status')!.actionHandler!({ project: 'p1', id: 'd1' });
      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/projects/p1/devices/d1/status');

      await cmds.get('test')!.actionHandler!({ project: 'p1', id: 'd1' });
      expect(apiClient.post).toHaveBeenCalledWith('/api/v1/projects/p1/devices/d1/test');
      expect(console.log).toHaveBeenCalledWith('\n--- Connection Test Result ---');
    });

    it('delegates create-wizard to the wizard module and exits on failure', async () => {
      const { root } = setup(apiClient, registerDevice);
      const cmd = root.commands.get('device')!.commands.get('create-wizard')!;
      (runDeviceCreateWizard as jest.Mock).mockResolvedValue(undefined);

      await cmd.actionHandler!();
      expect(runDeviceCreateWizard).toHaveBeenCalledWith({ apiClient });

      (runDeviceCreateWizard as jest.Mock).mockRejectedValue(new Error('cancelled'));
      await cmd.actionHandler!();
      expect(console.error).toHaveBeenCalledWith('Error:', 'cancelled');
      expect(exitSpy).toHaveBeenCalledWith(1);
    });

    it('reports device command failures with exit code 1', async () => {
      const { root } = setup(apiClient, registerDevice);
      const start = root.commands.get('device')!.commands.get('start')!;
      apiClient.post.mockRejectedValue(new Error('device busy'));

      await start.actionHandler!({ project: 'p1', id: 'd1' });
      expect(console.error).toHaveBeenCalledWith('Failed to start device: device busy');
      expect(process.exitCode).toBe(1);
    });
  });

  describe('collector commands', () => {
    it('prints running status with counts and collector table', async () => {
      const { root } = setup(apiClient, registerCollector);
      const status = root.commands.get('collector')!.commands.get('status')!;
      apiClient.get.mockResolvedValue({
        status: 'running',
        activeCount: 2,
        totalCount: 3,
        collectors: [
          { name: 'modbus', type: 'modbus', status: 'running', uptime: '1h' },
          { id: 'c2' },
        ],
      });

      await status.actionHandler!();

      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/collector/status');
      expect(console.log).toHaveBeenCalledWith('  Overall Status: ✓ running');
      expect(console.log).toHaveBeenCalledWith('  Active Collectors: 2');
      expect(console.log).toHaveBeenCalledWith('  Total Collectors:  3');
      const rows = (console.table as jest.Mock).mock.calls[0][0];
      expect(rows[0]).toEqual({
        Name: 'modbus',
        Type: 'modbus',
        Status: 'running',
        Uptime: '1h',
        'Last Collect': '-',
      });
      expect(rows[1]).toEqual({
        Name: 'c2',
        Type: '-',
        Status: '-',
        Uptime: '-',
        'Last Collect': '-',
      });
    });

    it('handles degraded status, missing fields and empty collectors', async () => {
      const { root } = setup(apiClient, registerCollector);
      const status = root.commands.get('collector')!.commands.get('status')!;
      apiClient.get.mockResolvedValue({ status: 'degraded', collectors: [] });

      await status.actionHandler!();

      expect(console.log).toHaveBeenCalledWith('  Overall Status: ✗ degraded');
      expect(console.table).not.toHaveBeenCalled();
    });

    it('treats ok status as healthy and reports errors', async () => {
      const { root } = setup(apiClient, registerCollector);
      const status = root.commands.get('collector')!.commands.get('status')!;
      apiClient.get.mockResolvedValueOnce({ status: 'ok' });
      await status.actionHandler!();
      expect(console.log).toHaveBeenCalledWith('  Overall Status: ✓ ok');

      apiClient.get.mockRejectedValueOnce(new Error('service unavailable'));
      await status.actionHandler!();
      expect(console.error).toHaveBeenCalledWith('Failed to get collector status: service unavailable');
      expect(process.exitCode).toBe(1);
    });
  });

  describe('system commands', () => {
    it('prints health details including uptime formatting and components', async () => {
      const { root } = setup(apiClient, registerSystem);
      const health = root.commands.get('system')!.commands.get('health')!;
      apiClient.get.mockResolvedValue({
        status: 'healthy',
        uptime: 125,
        version: '1.2.3',
        timestamp: '2026-01-01T00:00:00Z',
        components: {
          db: { status: 'ok' },
          cache: { status: 'down' },
          queue: {},
        },
      });

      await health.actionHandler!();

      expect(apiClient.get).toHaveBeenCalledWith('/api/health');
      expect(console.log).toHaveBeenCalledWith('  Status:     ✓ healthy');
      expect(console.log).toHaveBeenCalledWith('  Uptime:     2m 5s');
      expect(console.log).toHaveBeenCalledWith('  Version:    1.2.3');
      expect(console.log).toHaveBeenCalledWith('  Timestamp:  2026-01-01T00:00:00Z');
      expect(console.log).toHaveBeenCalledWith('    ✓ db: ok');
      expect(console.log).toHaveBeenCalledWith('    ✗ cache: down');
      expect(console.log).toHaveBeenCalledWith('    ✗ queue: unknown');
    });

    it('formats short and long uptime values and defaults health status', async () => {
      const { root } = setup(apiClient, registerSystem);
      const health = root.commands.get('system')!.commands.get('health')!;

      apiClient.get.mockResolvedValue({ status: 'ok', uptime: 45 });
      await health.actionHandler!();
      expect(console.log).toHaveBeenCalledWith('  Uptime:     45s');

      apiClient.get.mockResolvedValue({ uptime: 3660 });
      await health.actionHandler!();
      expect(console.log).toHaveBeenCalledWith('  Uptime:     1h 1m');
      expect(console.log).toHaveBeenCalledWith('  Status:     ✗ unknown');
    });

    it('fetches system info and reports errors', async () => {
      const { root } = setup(apiClient, registerSystem);
      const info = root.commands.get('system')!.commands.get('info')!;
      apiClient.get.mockResolvedValue({ version: '1.0.0' });

      await info.actionHandler!();
      expect(apiClient.get).toHaveBeenCalledWith('/api/system/info');
      expect(console.log).toHaveBeenCalledWith('\n--- System Info ---');

      apiClient.get.mockRejectedValue(new ApiError('denied', 403, 'forbidden'));
      await info.actionHandler!();
      expect(console.error).toHaveBeenCalledWith('Failed to get system info: denied');
      expect(process.exitCode).toBe(1);
    });
  });
});
