// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { Logger } from '@nestjs/common';

// ============================================================
// In-memory fs mock -- keeps all disk behavior inside the test
// ============================================================
jest.mock('fs', () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    existsSync: jest.fn((filePath: string) => store.has(filePath)),
    mkdirSync: jest.fn(),
    readFileSync: jest.fn((filePath: string) => store.get(filePath) ?? ''),
    writeFileSync: jest.fn((filePath: string, data: string) => {
      store.set(filePath, data);
    }),
    unlinkSync: jest.fn((filePath: string) => {
      store.delete(filePath);
    }),
    statSync: jest.fn((filePath: string) => ({ size: (store.get(filePath) ?? '').length })),
    promises: {
      writeFile: jest.fn(async (filePath: string, data: string) => {
        store.set(filePath, data);
      }),
    },
  };
});

import { OfflineCacheService, OfflineDataPoint } from '../offline-cache.service';

const mockedFs = require('fs') as any;

function makePoint(overrides: Partial<OfflineDataPoint> = {}): OfflineDataPoint {
  return {
    tagId: 'tag-001',
    deviceId: 'dev-001',
    projectId: 'project-001',
    value: 25.5,
    quality: 'good',
    timestamp: new Date('2025-01-01T10:00:00Z'),
    bufferedAt: 1000,
    ...overrides,
  };
}

describe('OfflineCacheService', () => {
  let service: OfflineCacheService;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockedFs.__store.clear();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'debug').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    service = new OfflineCacheService({
      maxCapacity: 2,
      dumpDir: '/tmp/offline-cache-test',
      autoFlushEnabled: true,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  // ------------------------------------------------------------
  // buffer / getBufferedData
  // ------------------------------------------------------------

  it('TC-OFC-001: should start with an empty buffer and the configured capacity', () => {
    const stats = service.getBufferStats();

    expect(service.getBufferedCount()).toBe(0);
    expect(stats.totalBuffered).toBe(0);
    expect(stats.maxCapacity).toBe(2);
    expect(stats.oldestTimestamp).toBeNull();
    expect(stats.newestTimestamp).toBeNull();
  });

  it('TC-OFC-002: should store buffered points and filter them by device id', () => {
    service.buffer('tag-001', makePoint());
    service.buffer('tag-002', makePoint({ tagId: 'tag-002', deviceId: 'dev-002', bufferedAt: 2000 }));

    expect(service.getBufferedCount()).toBe(2);
    expect(service.getBufferedData()).toHaveLength(2);
    expect(service.getBufferedData('dev-002')).toHaveLength(1);
    expect(service.getBufferedData('dev-002')[0].tagId).toBe('tag-002');
    expect(service.getBufferedData('unknown')).toHaveLength(0);
  });

  it('TC-OFC-003: should overwrite a point with the same tag id and bufferedAt key', () => {
    service.buffer('tag-001', makePoint({ value: 1 }));
    service.buffer('tag-001', makePoint({ value: 2 }));

    expect(service.getBufferedCount()).toBe(1);
    expect(service.getBufferedData()[0].value).toBe(2);
  });

  it('TC-OFC-004: should report the buffer as full exactly at maxCapacity', () => {
    expect(service.isBufferFull()).toBe(false);
    service.buffer('tag-001', makePoint());
    expect(service.isBufferFull()).toBe(false);
    service.buffer('tag-002', makePoint({ tagId: 'tag-002' }));

    expect(service.isBufferFull()).toBe(true);
  });

  it('TC-OFC-005: should drop the oldest quarter of data past the hard cap', () => {
    for (let i = 0; i < 5; i++) {
      service.buffer(
        `tag-${i}`,
        makePoint({ tagId: `tag-${i}`, bufferedAt: 1000 + i }),
      );
    }

    // maxCapacity=2, hardCap=4; at 5 entries fleet capacity, 2 oldest entries are dropped
    expect(service.getBufferedCount()).toBe(3);
    const bufferedAtValues = service.getBufferedData().map((point) => point.bufferedAt);
    expect(bufferedAtValues).not.toContain(1000);
    expect(bufferedAtValues).not.toContain(1001);
    expect(bufferedAtValues).toContain(1004);
  });

  // ------------------------------------------------------------
  // flush / retry
  // ------------------------------------------------------------

  it('TC-OFC-010: should keep buffered points when no writer registry is available', async () => {
    service.buffer('tag-001', makePoint());

    const flushed = await service.flush();

    expect(flushed).toEqual([]);
    expect(service.getBufferedCount()).toBe(1);
  });

  it('TC-OFC-011: should write through the registry and remove successfully flushed points', async () => {
    const writer = {
      name: 'redis-latest',
      writeBatch: jest.fn().mockResolvedValue(undefined),
    };
    const registry = { getWriters: () => [writer] } as any;
    service = new OfflineCacheService({ maxCapacity: 2, dumpDir: '/tmp/offline-cache-test' }, registry);
    service.buffer('tag-001', makePoint());

    const flushed = await service.flush();

    expect(flushed).toHaveLength(1);
    expect(flushed[0].tagId).toBe('tag-001');
    expect(writer.writeBatch).toHaveBeenCalledTimes(1);
    expect(writer.writeBatch).toHaveBeenCalledWith([
      expect.objectContaining({ tagId: 'tag-001', deviceId: 'dev-001', value: 25.5 }),
    ]);
    expect(writer.writeBatch.mock.calls[0][0][0]).not.toHaveProperty('bufferedAt');
    expect(service.getBufferedCount()).toBe(0);
  });

  it('TC-OFC-012: should limit a flush with maxBatch and dump the remaining points', async () => {
    const writer = { name: 'writer', writeBatch: jest.fn().mockResolvedValue(undefined) };
    const registry = { getWriters: () => [writer] } as any;
    service = new OfflineCacheService({ maxCapacity: 5, dumpDir: '/tmp/offline-cache-test' }, registry);
    service.buffer('tag-001', makePoint({ bufferedAt: 1000 }));
    service.buffer('tag-002', makePoint({ tagId: 'tag-002', bufferedAt: 2000 }));

    const flushed = await service.flush(1);

    expect(flushed).toHaveLength(1);
    expect(writer.writeBatch).toHaveBeenCalledTimes(1);
    expect(service.getBufferedCount()).toBe(1);
    expect(mockedFs.writeFileSync).toHaveBeenCalledTimes(1);
  });

  it('TC-OFC-013: should retry later when a writer fails instead of dropping points', async () => {
    const writer = {
      name: 'failing-writer',
      writeBatch: jest.fn().mockRejectedValue(new Error('storage down')),
    };
    const registry = { getWriters: () => [writer] } as any;
    service = new OfflineCacheService({ maxCapacity: 2, dumpDir: '/tmp/offline-cache-test' }, registry);
    service.buffer('tag-001', makePoint());

    const flushed = await service.flush();

    expect(flushed).toEqual([]);
    expect(service.getBufferedCount()).toBe(1);
    expect(Logger.prototype.error).toHaveBeenCalledWith(expect.stringContaining('storage down'));
  });

  // ------------------------------------------------------------
  // persistence / lifecycle
  // ------------------------------------------------------------

  it('TC-OFC-020: should load persisted points on module init and revive timestamps', () => {
    const dumpPath = require('path').join('/tmp/offline-cache-test', 'offline-cache-dump.json');
    mockedFs.__store.set(
      dumpPath,
      JSON.stringify([makePoint({ timestamp: new Date('2025-01-01T10:00:00Z') })]),
    );

    service.onModuleInit();

    expect(mockedFs.readFileSync).toHaveBeenCalledWith(dumpPath, 'utf-8');
    expect(service.getBufferedCount()).toBe(1);
    expect(service.getBufferedData()[0].timestamp).toBeInstanceOf(Date);
  });

  it('TC-OFC-021: should ignore a corrupt dump file without throwing', () => {
    const dumpPath = require('path').join('/tmp/offline-cache-test', 'offline-cache-dump.json');
    mockedFs.__store.set(dumpPath, 'not-json');

    expect(() => service.onModuleInit()).not.toThrow();
    expect(service.getBufferedCount()).toBe(0);
    expect(Logger.prototype.error).toHaveBeenCalled();
  });

  it('TC-OFC-022: should dump to disk and clear the buffer on module destroy', () => {
    service.buffer('tag-001', makePoint());

    service.onModuleDestroy();

    expect(mockedFs.writeFileSync).toHaveBeenCalledTimes(1);
    expect(service.getBufferedCount()).toBe(0);
  });

  it('TC-OFC-023: should remove the disk dump when the buffer is cleared', () => {
    const dumpPath = require('path').join('/tmp/offline-cache-test', 'offline-cache-dump.json');
    mockedFs.__store.set(dumpPath, 'stale');
    service.buffer('tag-001', makePoint());

    service.clear();

    expect(service.getBufferedCount()).toBe(0);
    expect(mockedFs.unlinkSync).toHaveBeenCalledWith(dumpPath);
    expect(mockedFs.__store.has(dumpPath)).toBe(false);
  });

  it('TC-OFC-024: should report timestamp bounds and dump file size in stats', () => {
    service.buffer('tag-001', makePoint({ bufferedAt: 3000 }));
    service.buffer('tag-002', makePoint({ tagId: 'tag-002', bufferedAt: 1000 }));
    const dumpPath = require('path').join('/tmp/offline-cache-test', 'offline-cache-dump.json');
    mockedFs.__store.set(dumpPath, 'dumped-bytes');

    const stats = service.getBufferStats();

    expect(stats.oldestTimestamp).toBe(1000);
    expect(stats.newestTimestamp).toBe(3000);
    expect(stats.dumpFileSize).toBeGreaterThan(0);
    expect(stats.dumpDir).toContain('offline-cache-dump.json');
  });
});
