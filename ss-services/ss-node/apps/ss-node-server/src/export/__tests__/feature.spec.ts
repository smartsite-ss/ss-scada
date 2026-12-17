// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('@ss-node/ss-core', () => ({
  DataPointRepository: class {},
  DataPointCacheService: class {},
}));

import { Logger } from '@nestjs/common';
import { DataExportService } from '../data-export.service';

describe('DataExportService', () => {
  let service: DataExportService;
  let mockRepo: { getValuesByDevice: jest.Mock; getValuesByProject: jest.Mock };
  let mockCache: { getMany: jest.Mock };
  let logSpy: jest.SpyInstance;

  const sampleRows = [
    { tagId: 'tag-001', value: 10, quality: 100 },
    { tagId: 'tag-002', value: 20, quality: 90 },
  ];

  beforeEach(() => {
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    mockRepo = {
      getValuesByDevice: jest.fn().mockResolvedValue(sampleRows),
      getValuesByProject: jest.fn().mockResolvedValue(sampleRows),
    };
    mockCache = { getMany: jest.fn() };
    service = new DataExportService(mockRepo as any, mockCache as any);
  });

  afterEach(() => {
    logSpy.mockRestore();
    jest.restoreAllMocks();
  });

  // ──────── data source selection ────────
  it('TC-EXP-001: exportCSV should query by deviceId when provided', async () => {
    const csv = await service.exportCSV({ deviceId: 'dev-001' });

    expect(mockRepo.getValuesByDevice).toHaveBeenCalledWith('dev-001');
    expect(mockRepo.getValuesByProject).not.toHaveBeenCalled();
    expect(csv).toContain('tagId,value,quality');
  });

  it('TC-EXP-002: exportCSV should query by projectId when deviceId is absent', async () => {
    await service.exportCSV({ projectId: 'proj-001' });

    expect(mockRepo.getValuesByProject).toHaveBeenCalledWith('proj-001');
    expect(mockRepo.getValuesByDevice).not.toHaveBeenCalled();
  });

  it('TC-EXP-003: exportCSV should read from the cache when tagIds are provided', async () => {
    mockCache.getMany.mockResolvedValue(
      new Map([
        [
          'tag-001',
          {
            tagId: 'tag-001',
            deviceId: 'dev-001',
            projectId: 'proj-001',
            value: 42,
            quality: 100,
            timestamp: '2026-01-01T00:00:00.000Z',
            cachedAt: '2026-01-01T00:00:01.000Z',
          },
        ],
      ]),
    );

    const csv = await service.exportCSV({ tagIds: ['tag-001'] });

    expect(mockCache.getMany).toHaveBeenCalledWith(['tag-001']);
    expect(csv).toContain('tag-001');
    expect(csv).toContain('2026-01-01T00:00:00.000Z');
  });

  it('TC-EXP-004: exportCSV should return an empty string when no filter matches', async () => {
    mockRepo.getValuesByDevice.mockResolvedValue([]);

    const csv = await service.exportCSV({ deviceId: 'dev-missing' });

    expect(csv).toBe('');
  });

  // ──────── CSV formatting ────────
  it('TC-EXP-010: formatCSV should quote cells containing commas and escape double quotes', async () => {
    mockRepo.getValuesByDevice.mockResolvedValue([{ name: 'a,b', note: 'say "hi"' }]);

    const csv = await service.exportCSV({ deviceId: 'dev-001' });

    expect(csv).toContain('"a,b"');
    expect(csv).toContain('"say ""hi"""');
  });

  it('TC-EXP-011: formatCSV should serialize Date values as ISO strings', async () => {
    mockRepo.getValuesByDevice.mockResolvedValue([
      { ts: new Date('2026-06-01T12:00:00.000Z'), value: 1 },
    ]);

    const csv = await service.exportCSV({ deviceId: 'dev-001' });

    expect(csv).toContain('2026-06-01T12:00:00.000Z');
  });

  it('TC-EXP-012: formatCSV should render null and undefined as empty cells', async () => {
    mockRepo.getValuesByDevice.mockResolvedValue([{ a: null, b: undefined, c: 1 }]);

    const csv = await service.exportCSV({ deviceId: 'dev-001' });

    expect(csv.split('\n')[1]).toBe(',,1');
  });

  // ──────── filters ────────
  it('TC-EXP-020: exportCSV should apply startTime and endTime filters', async () => {
    mockRepo.getValuesByDevice.mockResolvedValue([
      { tagId: 'early', timestamp: new Date('2026-01-01T00:00:00.000Z') },
      { tagId: 'inside', timestamp: new Date('2026-01-02T00:00:00.000Z') },
      { tagId: 'late', timestamp: new Date('2026-01-03T00:00:00.000Z') },
    ]);

    const csv = await service.exportCSV({
      deviceId: 'dev-001',
      startTime: new Date('2026-01-01T12:00:00.000Z'),
      endTime: new Date('2026-01-02T12:00:00.000Z'),
    });

    expect(csv).toContain('inside');
    expect(csv).not.toContain('early');
    expect(csv).not.toContain('late');
  });

  it('TC-EXP-021: exportCSV should limit rows to maxRows', async () => {
    const csv = await service.exportCSV({ deviceId: 'dev-001', maxRows: 1 });

    expect(csv.split('\n')).toHaveLength(2); // header + one data row
    expect(csv).toContain('tag-001');
    expect(csv).not.toContain('tag-002');
  });

  // ──────── format dispatch ────────
  it('TC-EXP-030: exportExcel should return a Buffer built from the CSV', async () => {
    const result = await service.exportExcel({ deviceId: 'dev-001' });

    expect(Buffer.isBuffer(result)).toBe(true);
    expect(result.toString('utf-8')).toContain('tagId,value,quality');
  });

  it('TC-EXP-031: exportToResult should dispatch csv format with text/csv content type', async () => {
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1700000000000);

    const result = await service.exportToResult({ deviceId: 'dev-001', format: 'csv' });

    expect(result.filename).toBe('export_1700000000000.csv');
    expect(result.contentType).toBe('text/csv');
    expect(typeof result.data).toBe('string');
    expect(result.rowCount).toBe(2);
    expect(nowSpy).toHaveBeenCalled();
  });

  it('TC-EXP-032: exportToResult should dispatch excel format with a Buffer and ms-excel type', async () => {
    const result = await service.exportToResult({ deviceId: 'dev-001', format: 'excel' });

    expect(Buffer.isBuffer(result.data)).toBe(true);
    expect(result.contentType).toBe('application/vnd.ms-excel');
    expect(result.filename).toMatch(/^export_\d+\.csv$/);
    expect(result.rowCount).toBe(2);
  });

  it('TC-EXP-033: exportToResult should default to csv format', async () => {
    const result = await service.exportToResult({ deviceId: 'dev-001' });

    expect(result.contentType).toBe('text/csv');
    expect(typeof result.data).toBe('string');
  });

  // ──────── streaming ────────
  it('TC-EXP-040: exportStream should yield a header row followed by data rows', async () => {
    const chunks: string[] = [];
    for await (const chunk of service.exportStream({ deviceId: 'dev-001' })) {
      chunks.push(chunk);
    }

    expect(chunks).toHaveLength(3);
    expect(chunks[0]).toBe('tagId,value,quality\n');
    expect(chunks[1]).toBe('tag-001,10,100\n');
    expect(chunks[2]).toBe('tag-002,20,90\n');
  });

  it('TC-EXP-041: exportStream should yield a single empty chunk for no rows', async () => {
    mockRepo.getValuesByDevice.mockResolvedValue([]);

    const chunks: string[] = [];
    for await (const chunk of service.exportStream({ deviceId: 'dev-missing' })) {
      chunks.push(chunk);
    }

    expect(chunks).toEqual(['']);
  });

  // ──────── error / boundary ────────
  it('TC-EXP-050: exportCSV should propagate repository errors', async () => {
    mockRepo.getValuesByDevice.mockRejectedValue(new Error('repository unavailable'));

    await expect(service.exportCSV({ deviceId: 'dev-001' })).rejects.toThrow(
      'repository unavailable',
    );
  });

  it('TC-EXP-051: exportToResult should report rowCount 0 for empty data', async () => {
    mockRepo.getValuesByDevice.mockResolvedValue([]);

    const result = await service.exportToResult({ deviceId: 'dev-missing' });

    expect(result.rowCount).toBe(0);
    expect(result.data).toBe('');
  });
});
