// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('@ss-node/ss-core', () => ({
  StructuredLogger: class {
    log = jest.fn();
    warn = jest.fn();
    error = jest.fn();
    debug = jest.fn();
  },
}));

import { DownsamplingService } from '../downsampling.service';

describe('DownsamplingService', () => {
  let service: DownsamplingService;
  let originalEnv: NodeJS.ProcessEnv;
  let mockAdapter: { health: jest.Mock };

  const aggregationCsv = [
    '#group,false,false,true,true',
    '#datatype,string,long,dateTime:RFC3339,double,string,string,string',
    ',result,table,_time,_value,tagId,deviceId,projectId',
    ',,0,2026-01-01T00:00:00Z,42.5,tag-001,dev-001,proj-001',
    ',,0,2026-01-01T01:00:00Z,43.5,tag-002,dev-001,proj-001',
  ].join('\n');

  beforeEach(() => {
    originalEnv = { ...process.env };
    process.env.INFLUXDB_URL = 'http://influx-mock:8086';
    process.env.INFLUXDB_TOKEN = 'test-token';
    process.env.INFLUXDB_ORG = 'test-org';
    process.env.INFLUXDB_BUCKET = 'test-bucket';
    delete process.env.DOWNSAMPLING_ENABLED;

    (global as any).fetch = jest.fn();

    mockAdapter = {
      health: jest.fn().mockResolvedValue({ status: 'healthy' }),
    };
    service = new DownsamplingService(mockAdapter as any);
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  // ──────── configuration ────────
  it('TC-DS-001: getDownsamplingConfig should be enabled by default with two tasks', () => {
    const config = service.getDownsamplingConfig();

    expect(config.enabled).toBe(true);
    expect(config.tasks).toHaveLength(2);
    expect(config.tasks[0]).toMatchObject({
      measurement: 'tag_values',
      granularity: '1h',
      aggregation: 'mean',
      retentionDays: 365,
      targetMeasurement: 'tag_values_1h',
    });
  });

  it('TC-DS-002: getDownsamplingConfig should be disabled when DOWNSAMPLING_ENABLED=false', () => {
    process.env.DOWNSAMPLING_ENABLED = 'false';

    expect(service.getDownsamplingConfig().enabled).toBe(false);
  });

  it('TC-DS-003: runAllTasks should return an empty array when disabled', async () => {
    process.env.DOWNSAMPLING_ENABLED = 'FALSE';

    const results = await service.runAllTasks();

    expect(results).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('TC-DS-004: runAllTasks should skip work when no token is configured', async () => {
    delete process.env.INFLUXDB_TOKEN;
    const noTokenService = new DownsamplingService(mockAdapter as any);

    const results = await noTokenService.runAllTasks();

    expect(results).toHaveLength(2);
    results.forEach((r) => {
      expect(r.success).toBe(false);
      expect(r.error).toBe('InfluxDB not available');
    });
  });

  // ──────── helper methods ────────
  it('TC-DS-010: parseRetentionDays should parse numeric day strings', () => {
    expect((service as any).parseRetentionDays('365d')).toBe(365);
    expect((service as any).parseRetentionDays('7')).toBe(7);
  });

  it('TC-DS-011: parseRetentionDays should return 0 for permanent or empty values', () => {
    expect((service as any).parseRetentionDays('permanent')).toBe(0);
    expect((service as any).parseRetentionDays('')).toBe(0);
  });

  it('TC-DS-012: deriveTargetMeasurement should append the granularity', () => {
    expect((service as any).deriveTargetMeasurement('1h')).toBe('tag_values_1h');
    expect((service as any).deriveTargetMeasurement('1d')).toBe('tag_values_1d');
  });

  it('TC-DS-013: getRangeForGranularity should map known granularities and default to -24h', () => {
    expect((service as any).getRangeForGranularity('1h')).toBe('-24h');
    expect((service as any).getRangeForGranularity('1d')).toBe('-7d');
    expect((service as any).getRangeForGranularity('5m')).toBe('-24h');
  });

  it('TC-DS-014: buildAggregationFluxQuery should build a valid Flux query', () => {
    const query = (service as any).buildAggregationFluxQuery('tag_values', '1h', 'mean');

    expect(query).toContain('from(bucket: "test-bucket")');
    expect(query).toContain('range(start: -24h)');
    expect(query).toContain('r["_measurement"] == "tag_values"');
    expect(query).toContain('aggregateWindow(every: 1h, fn: mean, createEmpty: false)');
  });

  it('TC-DS-015: buildAggregationFluxQuery should map last aggregation to last', () => {
    const query = (service as any).buildAggregationFluxQuery('tag_values_1h', '1d', 'last');

    expect(query).toContain('aggregateWindow(every: 1d, fn: last, createEmpty: false)');
  });

  // ──────── CSV parsing ────────
  it('TC-DS-020: parseAggregationCsv should skip comment lines and parse data points', () => {
    const points = (service as any).parseAggregationCsv(aggregationCsv);

    expect(points).toHaveLength(2);
    expect(points[0]).toEqual({
      timestamp: new Date('2026-01-01T00:00:00Z'),
      value: 42.5,
      tagId: 'tag-001',
      deviceId: 'dev-001',
      projectId: 'proj-001',
    });
  });

  it('TC-DS-021: parseAggregationCsv should return empty for empty input', () => {
    expect((service as any).parseAggregationCsv('')).toEqual([]);
    expect((service as any).parseAggregationCsv('   \n  ')).toEqual([]);
  });

  it('TC-DS-022: parseAggregationCsv should skip rows with non-numeric values', () => {
    const csv = [
      ',result,table,_time,_value,tagId,deviceId,projectId',
      ',,0,2026-01-01T00:00:00Z,NaN,tag-001,dev-001,proj-001',
      ',,0,2026-01-01T01:00:00Z,7.25,tag-002,dev-001,proj-001',
    ].join('\n');

    const points = (service as any).parseAggregationCsv(csv);

    expect(points).toHaveLength(1);
    expect(points[0].value).toBe(7.25);
  });

  // ──────── line protocol ────────
  it('TC-DS-030: toLineProtocol should escape tag values and convert timestamps to nanoseconds', () => {
    const line = (service as any).toLineProtocol('tag_values_1h', {
      timestamp: new Date('2026-01-01T00:00:00Z'),
      value: 12,
      tagId: 'tag,=1',
      deviceId: 'dev 1',
      projectId: 'proj=1',
    });

    expect(line).toContain('tagId=tag\\,\\=1');
    expect(line).toContain('deviceId=dev\\ 1');
    expect(line).toContain('value=12');
    expect(line).toContain(String(new Date('2026-01-01T00:00:00Z').getTime() * 1_000_000));
  });

  it('TC-DS-031: writeAggregatedPoints should return 0 for an empty point list', async () => {
    expect(await (service as any).writeAggregatedPoints('target', [])).toBe(0);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  // ──────── availability ────────
  it('TC-DS-040: isInfluxDbAvailable should accept healthy and degraded adapter status', async () => {
    mockAdapter.health.mockResolvedValueOnce({ status: 'healthy' });
    expect(await (service as any).isInfluxDbAvailable()).toBe(true);

    mockAdapter.health.mockResolvedValueOnce({ status: 'degraded' });
    expect(await (service as any).isInfluxDbAvailable()).toBe(true);
  });

  it('TC-DS-041: isInfluxDbAvailable should reject unhealthy status and health-check errors', async () => {
    mockAdapter.health.mockResolvedValueOnce({ status: 'unhealthy' });
    expect(await (service as any).isInfluxDbAvailable()).toBe(false);

    mockAdapter.health.mockRejectedValueOnce(new Error('adapter down'));
    expect(await (service as any).isInfluxDbAvailable()).toBe(false);
  });

  // ──────── end-to-end task execution ────────
  it('TC-DS-050: executeDownsamplingTask should query and write aggregated points', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, text: async () => aggregationCsv })
      .mockResolvedValueOnce({ ok: true, status: 204, text: async () => '' });

    const result = await (service as any).executeDownsamplingTask({
      measurement: 'tag_values',
      granularity: '1h',
      aggregation: 'mean',
      retentionDays: 365,
      targetMeasurement: 'tag_values_1h',
    });

    expect(result.success).toBe(true);
    expect(result.processedCount).toBe(2);
    expect(result.writtenCount).toBe(2);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('TC-DS-051: executeDownsamplingTask should fail cleanly when no token is configured', async () => {
    delete process.env.INFLUXDB_TOKEN;
    const noTokenService = new DownsamplingService(mockAdapter as any);

    const result = await (noTokenService as any).executeDownsamplingTask({
      measurement: 'tag_values',
      granularity: '1h',
      aggregation: 'mean',
      retentionDays: 365,
      targetMeasurement: 'tag_values_1h',
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe('INFLUXDB_TOKEN is not configured');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('TC-DS-052: executeFluxQuery should throw on a non-ok HTTP response', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => 'internal error',
    });

    await expect((service as any).executeFluxQuery('from(bucket: "x")')).rejects.toThrow(
      'InfluxDB query failed (500): internal error',
    );
  });

  it('TC-DS-053: executeDownsamplingTask should mark success with zero points when CSV is empty', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      text: async () => '',
    });

    const result = await (service as any).executeDownsamplingTask({
      measurement: 'tag_values',
      granularity: '1h',
      aggregation: 'mean',
      retentionDays: 365,
      targetMeasurement: 'tag_values_1h',
    });

    expect(result.success).toBe(true);
    expect(result.processedCount).toBe(0);
    expect(result.writtenCount).toBe(0);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});
