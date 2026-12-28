// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { PipelineContext } from '../pipeline/pipeline-orchestrator';
import { PublishStep } from '../pipeline/steps/publish.step';
import { CacheUpdateStep } from '../pipeline/steps/cache-update.step';
import { QualityCheckStep } from '../pipeline/steps/quality-check.step';
import { FormatStep } from '../pipeline/steps/format.step';
import { DeadbandStep } from '../pipeline/steps/deadband.step';

function makeContext(overrides: Partial<PipelineContext> = {}): PipelineContext {
  return {
    tagId: 'tag-001',
    deviceId: 'device-001',
    projectId: 'project-001',
    rawValue: 12.345,
    transformedValue: 12.345,
    quality: 'good',
    shouldPersist: true,
    shouldPublish: true,
    startTime: Date.now(),
    errors: [],
    ...overrides,
  } as PipelineContext;
}

describe('PublishStep', () => {
  it('skips entirely when shouldPersist is false', async () => {
    const eventBus: any = { emit: jest.fn() };
    const step = new PublishStep(eventBus);
    const ctx = makeContext({ shouldPersist: false });

    await expect(step.process(ctx)).resolves.toBe(ctx);
    expect(eventBus.emit).not.toHaveBeenCalled();
  });

  it('emits data_point_changed payload with formatted display value', async () => {
    const eventBus: any = { emit: jest.fn() };
    const step = new PublishStep(eventBus);
    const ctx = makeContext({ formattedValue: '12.35', quality: 'good' });

    const result = await step.process(ctx);

    expect(result).toBe(ctx);
    expect(eventBus.emit).toHaveBeenCalledTimes(1);
    const [event, payload] = eventBus.emit.mock.calls[0];
    expect(event).toBe('data_point_changed');
    expect(payload).toMatchObject({
      tagId: 'tag-001',
      deviceId: 'device-001',
      projectId: 'project-001',
      value: 12.345,
      displayValue: '12.35',
      quality: 'good',
    });
    expect(new Date(payload.timestamp).toISOString()).toBe(payload.timestamp);
    expect(payload.errors).toBeUndefined();
    expect(payload.activeAlarms).toBeUndefined();
  });

  it('falls back to transformedValue string when formattedValue is absent', async () => {
    const eventBus: any = { emit: jest.fn() };
    const step = new PublishStep(eventBus);
    await step.process(makeContext({ transformedValue: 42, formattedValue: undefined }));
    expect(eventBus.emit.mock.calls[0][1].displayValue).toBe('42');
  });

  it('attaches step errors to the payload when present', async () => {
    const eventBus: any = { emit: jest.fn() };
    const step = new PublishStep(eventBus);
    const errors = [{ step: 'Transform', message: 'bad', code: 'E1' }];
    await step.process(makeContext({ errors }));
    expect(eventBus.emit.mock.calls[0][1].errors).toEqual(errors);
  });

  it('includes activeAlarms and emits alarm_triggered for each triggered alarm', async () => {
    const eventBus: any = { emit: jest.fn() };
    const step = new PublishStep(eventBus);
    const alarms = [
      {
        alarmId: 'a1',
        tagId: 'tag-001',
        condition: { severity: 'critical', type: 'gt' },
        message: 'high',
      },
      {
        alarmId: 'a2',
        tagId: 'tag-001',
        condition: { severity: 'warning', type: 'lt' },
        message: 'low',
      },
    ];
    const ctx = makeContext({ triggeredAlarms: alarms } as any);

    await step.process(ctx);

    const dataPayload = eventBus.emit.mock.calls.find((c: any) => c[0] === 'data_point_changed')[1];
    expect(dataPayload.activeAlarms).toEqual([
      { alarmId: 'a1', level: 'critical', condition: 'gt', message: 'high' },
      { alarmId: 'a2', level: 'warning', condition: 'lt', message: 'low' },
    ]);
    const alarmEmits = eventBus.emit.mock.calls.filter((c: any) => c[0] === 'alarm_triggered');
    expect(alarmEmits).toHaveLength(2);
    expect(alarmEmits[0][1]).toBe(alarms[0]);
    expect(alarmEmits[1][1]).toBe(alarms[1]);
  });

  it('omits activeAlarms when the triggered alarm list is empty', async () => {
    const eventBus: any = { emit: jest.fn() };
    const step = new PublishStep(eventBus);
    await step.process(makeContext({ triggeredAlarms: [] } as any));
    expect(eventBus.emit).toHaveBeenCalledTimes(1);
    expect(eventBus.emit.mock.calls[0][1]).not.toHaveProperty('activeAlarms');
  });

  it('emits alarm_normalized events after data and alarm events', async () => {
    const eventBus: any = { emit: jest.fn() };
    const step = new PublishStep(eventBus);
    const normalized = [
      { tagId: 'tag-001', conditionType: 'gt', value: 10, message: 'back to normal' },
      { tagId: 'tag-001', conditionType: 'lt', value: 5, message: 'normal low' },
    ];
    const ctx = makeContext({ normalizedAlarms: normalized } as any);

    await step.process(ctx);

    const names = eventBus.emit.mock.calls.map((c: any) => c[0]);
    expect(names[0]).toBe('data_point_changed');
    expect(names.filter((n: string) => n === 'alarm_normalized')).toHaveLength(2);
    expect(eventBus.emit.mock.calls[1][1]).toBe(normalized[0]);
  });

  it('does not throw when event bus is absent', async () => {
    const step = new PublishStep(undefined);
    const ctx = makeContext({ triggeredAlarms: [{ alarmId: 'a' }] } as any);
    await expect(step.process(ctx)).resolves.toBe(ctx);
  });

  it('catches event bus errors and records PUBLISH_ERROR without interrupting the pipeline', async () => {
    const eventBus: any = {
      emit: jest.fn(() => {
        throw new Error('socket closed');
      }),
    };
    const step = new PublishStep(eventBus);
    const ctx = makeContext();

    await expect(step.process(ctx)).resolves.toBe(ctx);
    expect(ctx.errors).toEqual([
      { step: 'Publish', message: 'socket closed', code: 'PUBLISH_ERROR' },
    ]);
  });

  it('uses a generic message for non-Error exceptions', async () => {
    const eventBus: any = {
      emit: jest.fn(() => {
        throw 'boom';
      }),
    };
    const step = new PublishStep(eventBus);
    const ctx = makeContext();

    await step.process(ctx);
    expect(ctx.errors[0]).toEqual({
      step: 'Publish',
      message: 'Unknown publish error',
      code: 'PUBLISH_ERROR',
    });
  });

  it('declares name and order metadata', () => {
    const step = new PublishStep();
    expect(step.name).toBe('Publish');
    expect(step.order).toBe(8);
  });
});

describe('CacheUpdateStep', () => {
  it('records a cache miss for the first tag and a hit for repeated updates', async () => {
    const metrics: any = { recordCacheMiss: jest.fn(), recordCacheHit: jest.fn() };
    const step = new CacheUpdateStep(metrics);

    await step.process(makeContext({ transformedValue: 1 }));
    expect(metrics.recordCacheMiss).toHaveBeenCalledTimes(1);
    expect(metrics.recordCacheHit).not.toHaveBeenCalled();

    await step.process(makeContext({ transformedValue: 2, quality: 'bad' }));
    expect(metrics.recordCacheMiss).toHaveBeenCalledTimes(1);
    expect(metrics.recordCacheHit).toHaveBeenCalledTimes(1);

    const latest = step.getLatest('tag-001');
    expect(latest).toMatchObject({
      tagId: 'tag-001',
      deviceId: 'device-001',
      projectId: 'project-001',
      value: 2,
      quality: 'bad',
      errorCount: 0,
    });
  });

  it('stores error count from the context', async () => {
    const step = new CacheUpdateStep();
    await step.process(
      makeContext({ errors: [{ step: 'Transform', message: 'x', code: 'E' }] as any }),
    );
    expect(step.getLatest('tag-001')?.errorCount).toBe(1);
  });

  it('works without a metrics service', async () => {
    const step = new CacheUpdateStep(undefined);
    await expect(step.process(makeContext())).resolves.toBeDefined();
    expect(step.getAll()).toHaveLength(1);
  });

  it('filters records by device and project and reports stats', async () => {
    const step = new CacheUpdateStep();
    await step.process(makeContext({ tagId: 't1', deviceId: 'd1', projectId: 'p1', quality: 'good' }));
    await step.process(makeContext({ tagId: 't2', deviceId: 'd1', projectId: 'p1', quality: 'bad' }));
    await step.process(
      makeContext({ tagId: 't3', deviceId: 'd2', projectId: 'p1', quality: 'comm_error' }),
    );
    await step.process(makeContext({ tagId: 't4', deviceId: 'd2', projectId: 'p2', quality: 'uncertain' }));

    expect(step.getByDevice('d1').map((r) => r.tagId).sort()).toEqual(['t1', 't2']);
    expect(step.getByProject('p2').map((r) => r.tagId)).toEqual(['t4']);
    expect(step.getStats()).toEqual({ total: 4, good: 1, bad: 1, commError: 1 });
  });

  it('clears individual tags, devices and all records', async () => {
    const step = new CacheUpdateStep();
    await step.process(makeContext({ tagId: 't1', deviceId: 'd1' }));
    await step.process(makeContext({ tagId: 't2', deviceId: 'd1' }));
    await step.process(makeContext({ tagId: 't3', deviceId: 'd2' }));

    expect(step.clearTag('missing')).toBe(false);
    expect(step.clearTag('t1')).toBe(true);
    expect(step.clearDevice('d1')).toBe(1);
    expect(step.getAll().map((r) => r.tagId)).toEqual(['t3']);

    step.clearAll();
    expect(step.getAll()).toEqual([]);
  });

  it('catches metrics failures and records CACHE_ERROR while keeping the cached record', async () => {
    const metrics: any = {
      recordCacheMiss: jest.fn(() => {
        throw new Error('metrics down');
      }),
      recordCacheHit: jest.fn(),
    };
    const step = new CacheUpdateStep(metrics);
    const ctx = makeContext();

    await expect(step.process(ctx)).resolves.toBe(ctx);
    expect(ctx.errors).toEqual([
      { step: 'CacheUpdate', message: 'metrics down', code: 'CACHE_ERROR' },
    ]);
    expect(step.getLatest('tag-001')).toBeDefined();
  });

  it('handles non-Error exceptions during cache update', async () => {
    const metrics: any = {
      recordCacheMiss: jest.fn(() => {
        throw 'string failure';
      }),
      recordCacheHit: jest.fn(),
    };
    const step = new CacheUpdateStep(metrics);
    const ctx = makeContext();

    await step.process(ctx);
    expect(ctx.errors).toEqual([
      { step: 'CacheUpdate', message: 'Unknown cache update error', code: 'CACHE_ERROR' },
    ]);
  });
});

describe('QualityCheckStep', () => {
  const step = new QualityCheckStep();

  it('preserves an existing bad quality from an earlier step without duplicating errors', async () => {
    const ctx = makeContext({ quality: 'bad', transformedValue: null });
    await step.process(ctx);
    expect(ctx.quality).toBe('bad');
    expect(ctx.errors).toEqual([]);
  });

  it('re-evaluates when quality is unknown', async () => {
    const ctx = makeContext({ quality: 'unknown', transformedValue: 5 });
    await step.process(ctx);
    expect(ctx.quality).toBe('good');
  });

  it('marks null or undefined values as bad with QUALITY_NULL', async () => {
    for (const value of [null, undefined]) {
      const ctx = makeContext({ transformedValue: value as any });
      await step.process(ctx);
      expect(ctx.quality).toBe('bad');
      expect(ctx.errors[0].code).toBe('QUALITY_NULL');
    }
  });

  it('skips numeric validation for boolean and string values even with range limits', async () => {
    for (const value of [true, false, 'OK']) {
      const ctx = makeContext({
        transformedValue: value as any,
        tagConfig: { rangeMin: 1000, rangeMax: 2000 } as any,
      });
      await step.process(ctx);
      expect(ctx.quality).toBe('good');
      expect(ctx.errors).toEqual([]);
    }
  });

  it('marks non-finite numbers as bad with QUALITY_NAN', async () => {
    for (const value of [NaN, Infinity, -Infinity]) {
      const ctx = makeContext({ transformedValue: value });
      await step.process(ctx);
      expect(ctx.quality).toBe('bad');
      expect(ctx.errors[0].code).toBe('QUALITY_NAN');
    }
  });

  it('flags values below rangeMin and above rangeMax as out_of_range', async () => {
    const below = makeContext({
      transformedValue: -1,
      tagConfig: { rangeMin: 0, rangeMax: 100 } as any,
    });
    await step.process(below);
    expect(below.quality).toBe('out_of_range');
    expect(below.errors[0].code).toBe('QUALITY_RANGE');

    const above = makeContext({
      transformedValue: 101,
      tagConfig: { rangeMin: 0, rangeMax: 100 } as any,
    });
    await step.process(above);
    expect(above.quality).toBe('out_of_range');
    expect(above.errors[0].code).toBe('QUALITY_RANGE');
  });

  it('accepts values exactly on the range boundaries', async () => {
    for (const value of [0, 100]) {
      const ctx = makeContext({
        transformedValue: value,
        tagConfig: { rangeMin: 0, rangeMax: 100 } as any,
      });
      await step.process(ctx);
      expect(ctx.quality).toBe('good');
    }
  });

  it('flags stale data when age exceeds maxAge seconds', async () => {
    const stale = makeContext({
      transformedValue: 1,
      rawTimestamp: new Date(Date.now() - 5000),
      tagConfig: { maxAge: 2 } as any,
    });
    await step.process(stale);
    expect(stale.quality).toBe('stale');
    expect(stale.errors[0].code).toBe('QUALITY_STALE');

    const fresh = makeContext({
      transformedValue: 1,
      rawTimestamp: new Date(Date.now() - 500),
      tagConfig: { maxAge: 2 } as any,
    });
    await step.process(fresh);
    expect(fresh.quality).toBe('good');
  });

  it('ignores maxAge when rawTimestamp is missing', async () => {
    const ctx = makeContext({ transformedValue: 1, tagConfig: { maxAge: 1 } as any });
    await step.process(ctx);
    expect(ctx.quality).toBe('good');
  });

  it('sets uncertain quality when an unexpected exception occurs', async () => {
    const ctx = makeContext({ transformedValue: Symbol('bad') as any });
    await step.process(ctx);
    expect(ctx.quality).toBe('uncertain');
    expect(ctx.errors[0].code).toBe('QUALITY_ERROR');
  });

  it('declares name and order metadata', () => {
    expect(step.name).toBe('QualityCheck');
    expect(step.order).toBe(3);
  });
});

describe('FormatStep', () => {
  const step = new FormatStep();

  it('does nothing when shouldPersist is false', async () => {
    const ctx = makeContext({ shouldPersist: false, transformedValue: 1.234 });
    await step.process(ctx);
    expect(ctx.formattedValue).toBeUndefined();
  });

  it('clears formattedValue for nullish transformed values', async () => {
    for (const value of [null, undefined]) {
      const ctx = makeContext({ transformedValue: value as any, formattedValue: 'stale' });
      await step.process(ctx);
      expect(ctx.formattedValue).toBeUndefined();
    }
  });

  it('formats booleans and strings without precision formatting', async () => {
    const boolCtx = makeContext({ transformedValue: true });
    await step.process(boolCtx);
    expect(boolCtx.formattedValue).toBe('true');

    const falseCtx = makeContext({ transformedValue: false });
    await step.process(falseCtx);
    expect(falseCtx.formattedValue).toBe('false');

    const strCtx = makeContext({ transformedValue: 'OK' as any });
    await step.process(strCtx);
    expect(strCtx.formattedValue).toBe('OK');
  });

  it('uses %.2f by default for numeric values', async () => {
    const ctx = makeContext({ transformedValue: 3.14159 });
    await step.process(ctx);
    expect(ctx.formattedValue).toBe('3.14');

    const intCtx = makeContext({ transformedValue: 2 });
    await step.process(intCtx);
    expect(intCtx.formattedValue).toBe('2.00');
  });

  it('supports decimal precision formats', async () => {
    const ctx = makeContext({
      transformedValue: 1.23456,
      tagConfig: { displayFormat: '%.3f' } as any,
    });
    await step.process(ctx);
    expect(ctx.formattedValue).toBe('1.235');
  });

  it('supports integer formats %d, %i and %.0f with rounding', async () => {
    for (const format of ['%d', '%i', '%.0f']) {
      const ctx = makeContext({
        transformedValue: 2.6,
        tagConfig: { displayFormat: format } as any,
      });
      await step.process(ctx);
      expect(ctx.formattedValue).toBe('3');
    }
  });

  it('supports hex formats with case and zero padding', async () => {
    const cases: Array<[number, string, string]> = [
      [255, '%X', 'FF'],
      [10, '%04X', '000A'],
      [255, '%x', 'ff'],
      [255, '%08x', '000000ff'],
    ];
    for (const [value, format, expected] of cases) {
      const ctx = makeContext({
        transformedValue: value,
        tagConfig: { displayFormat: format } as any,
      });
      await step.process(ctx);
      expect(ctx.formattedValue).toBe(expected);
    }
  });

  it('returns plain string for negative hex input and unsupported formats', async () => {
    const negativeHex = makeContext({
      transformedValue: -1,
      tagConfig: { displayFormat: '%X' } as any,
    });
    await step.process(negativeHex);
    expect(negativeHex.formattedValue).toBe('-1');

    const unsupported = makeContext({
      transformedValue: 12.5,
      tagConfig: { displayFormat: '%q' } as any,
    });
    await step.process(unsupported);
    expect(unsupported.formattedValue).toBe('12.5');
  });

  it('falls back to string value and pushes FORMAT_ERROR on unexpected failure', async () => {
    const ctx = makeContext({
      transformedValue: 5,
      tagConfig: {
        get displayFormat(): string {
          throw new Error('bad format config');
        },
      } as any,
    });
    await step.process(ctx);
    expect(ctx.formattedValue).toBe('5');
    expect(ctx.errors).toEqual([
      { step: 'Format', message: 'bad format config', code: 'FORMAT_ERROR' },
    ]);
  });

  it('declares name and order metadata', () => {
    expect(step.name).toBe('Format');
    expect(step.order).toBe(7);
  });
});

describe('DeadbandStep', () => {
  let step: DeadbandStep;

  beforeEach(() => {
    step = new DeadbandStep();
  });

  it('always resets shouldPersist to true for null or missing deadband config', async () => {
    const nullCtx = makeContext({ transformedValue: null, shouldPersist: false });
    await step.process(nullCtx);
    expect(nullCtx.shouldPersist).toBe(true);

    const noConfig = makeContext({ shouldPersist: false });
    await step.process(noConfig);
    expect(noConfig.shouldPersist).toBe(true);
    expect(step.getLastValue('tag-001')).toBeUndefined();
  });

  it('records the first numeric value and passes it through', async () => {
    const ctx = makeContext({
      transformedValue: 10,
      tagConfig: { deadband: { type: 'absolute', value: 1 } } as any,
    });
    await step.process(ctx);
    expect(ctx.shouldPersist).toBe(true);
    expect(step.getLastValue('tag-001')?.value).toBe(10);
    expect(step.getLastValue('tag-001')?.bypassCount).toBe(0);
  });

  it('filters changes within the absolute deadband and increments bypassCount', async () => {
    const config = { deadband: { type: 'absolute', value: 1 } } as any;
    await step.process(makeContext({ transformedValue: 10, tagConfig: config }));

    const within = makeContext({ transformedValue: 10.5, tagConfig: config });
    await step.process(within);
    expect(within.shouldPersist).toBe(false);
    expect(step.getLastValue('tag-001')?.value).toBe(10);
    expect(step.getLastValue('tag-001')?.bypassCount).toBe(1);

    const boundary = makeContext({ transformedValue: 11, tagConfig: config });
    await step.process(boundary);
    expect(boundary.shouldPersist).toBe(true);
    expect(step.getLastValue('tag-001')?.value).toBe(11);
    expect(step.getLastValue('tag-001')?.bypassCount).toBe(0);
  });

  it('defaults to absolute type and 0.01 threshold when omitted', async () => {
    const config = { deadband: {} } as any;
    await step.process(makeContext({ transformedValue: 1, tagConfig: config }));
    const filtered = makeContext({ transformedValue: 1.005, tagConfig: config });
    await step.process(filtered);
    expect(filtered.shouldPersist).toBe(false);

    const pass = makeContext({ transformedValue: 1.01, tagConfig: config });
    await step.process(pass);
    expect(pass.shouldPersist).toBe(true);
  });

  it('supports percent deadband and avoids division by zero when last value is zero', async () => {
    const config = { deadband: { type: 'percent', value: 1 } } as any;
    await step.process(makeContext({ transformedValue: 100, tagConfig: config }));

    const filtered = makeContext({ transformedValue: 100.5, tagConfig: config });
    await step.process(filtered);
    expect(filtered.shouldPersist).toBe(false);

    const passed = makeContext({ transformedValue: 102, tagConfig: config });
    await step.process(passed);
    expect(passed.shouldPersist).toBe(true);

    const zeroCtx = makeContext({ tagId: 'tag-zero', transformedValue: 0, tagConfig: config });
    await step.process(zeroCtx);
    const fromZero = makeContext({ tagId: 'tag-zero', transformedValue: 0.001, tagConfig: config });
    await step.process(fromZero);
    expect(fromZero.shouldPersist).toBe(true);
  });

  it('supports time deadband using elapsed time since last collection', async () => {
    const config = { deadband: { type: 'time', value: 10 } } as any;
    await step.process(makeContext({ transformedValue: 5, tagConfig: config }));

    const tooSoon = makeContext({ transformedValue: 6, tagConfig: config });
    await step.process(tooSoon);
    expect(tooSoon.shouldPersist).toBe(false);

    // Simulate the previous collection happening long ago
    const record = step.getLastValue('tag-001')!;
    record.timestamp = new Date(Date.now() - 20_000);

    const later = makeContext({ transformedValue: 6, tagConfig: config });
    await step.process(later);
    expect(later.shouldPersist).toBe(true);
  });

  it('falls back to absolute threshold for unknown deadband types', async () => {
    const config = { deadband: { type: 'mystery', value: 2 } } as any;
    await step.process(makeContext({ transformedValue: 10, tagConfig: config }));

    const filtered = makeContext({ transformedValue: 11, tagConfig: config });
    await step.process(filtered);
    expect(filtered.shouldPersist).toBe(false);
  });

  it('isolates state per tag and supports clearTag and clearAll', async () => {
    const config = { deadband: { type: 'absolute', value: 1 } } as any;
    await step.process(makeContext({ tagId: 't1', transformedValue: 10, tagConfig: config }));
    await step.process(makeContext({ tagId: 't2', transformedValue: 20, tagConfig: config }));

    expect(step.getLastValue('t1')?.value).toBe(10);
    expect(step.getLastValue('t2')?.value).toBe(20);

    expect(step.clearTag('t1')).toBe(true);
    expect(step.clearTag('t1')).toBe(false);
    expect(step.getLastValue('t1')).toBeUndefined();

    step.clearAll();
    expect(step.getLastValue('t2')).toBeUndefined();
  });

  it('catches config read failures and passes the value through with DEADBAND_ERROR', async () => {
    const ctx = makeContext({
      transformedValue: 10,
      shouldPersist: false,
      tagConfig: {
        get deadband(): any {
          throw new Error('corrupt config');
        },
      } as any,
    });
    await step.process(ctx);
    expect(ctx.shouldPersist).toBe(true);
    expect(ctx.errors).toEqual([
      { step: 'Deadband', message: 'corrupt config', code: 'DEADBAND_ERROR' },
    ]);
  });

  it('declares name and order metadata', () => {
    expect(step.name).toBe('Deadband');
    expect(step.order).toBe(2);
  });
});
