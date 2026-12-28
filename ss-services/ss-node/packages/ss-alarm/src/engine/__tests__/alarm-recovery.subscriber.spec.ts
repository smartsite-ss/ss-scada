// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

// ============================================================
// Mock @ss-node/ss-sdk -- entity imports enums
// ============================================================
jest.mock('@ss-node/ss-sdk', () => ({
  AlarmLevel: { INFO: 'info', WARNING: 'warning', ERROR: 'error', CRITICAL: 'critical' },
  AlarmStatus: {
    ACTIVE: 'active',
    ACKNOWLEDGED: 'acknowledged',
    CLEARED: 'cleared',
    SHELVED: 'shelved',
  },
  AlarmCondition: {},
  DataQuality: {},
  DeviceStatus: {},
  DeviceType: {},
  SortOrder: { ASC: 'ASC', DESC: 'DESC' },
  PaginationDto: class {},
}));

// ============================================================
// Mock @ss-node/ss-device -- entity file imports DataTag
// ============================================================
jest.mock('@ss-node/ss-device', () => ({
  DataTag: class {},
  Device: class {},
  DeviceGroup: class {},
  DeviceModule: class {},
  DeviceService: class {},
  TagDataType: {},
  DeadbandMode: {},
  ConversionType: {},
}));

// ============================================================
// Mock @ss-node/ss-collector-sdk -- chained dependency of device module
// ============================================================
jest.mock('@ss-node/ss-collector-sdk', () => ({
  PluginRegistry: class {},
  PipelineModule: class {},
  PERSIST_WRITER: 'PERSIST_WRITER',
}));

import { AlarmRecoverySubscriber } from '../alarm-recovery.subscriber';
import { AlarmRule, AlarmRecord, AlarmStatus } from '../../entities/alarm.entity';

describe('AlarmRecoverySubscriber', () => {
  let subscriber: AlarmRecoverySubscriber;
  let mockEventBus: any;
  let mockProjectDbService: any;
  let mockRecordRepo: any;
  let mockRuleRepo: any;
  let handler: ((event: any) => Promise<void>) | null;

  const normalizedEvent = (overrides: Record<string, any> = {}) => ({
    tagId: 'tag-001',
    deviceId: 'device-001',
    projectId: 'proj-001',
    value: 25.5,
    conditionType: 'gt',
    message: 'recovered',
    ...overrides,
  });

  beforeEach(() => {
    handler = null;
    mockRecordRepo = {
      find: jest.fn().mockResolvedValue([]),
      save: jest.fn(async (records: any) => records),
    };
    mockRuleRepo = {
      find: jest.fn().mockResolvedValue([]),
    };
    mockEventBus = {
      on: jest.fn((event: string, cb: any) => {
        if (event === 'alarm_normalized') handler = cb;
      }),
      off: jest.fn(),
      emit: jest.fn(),
    };
    mockProjectDbService = {
      getSystemDb: jest.fn().mockResolvedValue({
        getRepository: jest.fn((entity: any) => {
          if (entity === AlarmRecord) return mockRecordRepo;
          if (entity === AlarmRule) return mockRuleRepo;
          return null;
        }),
      }),
    };
    subscriber = new AlarmRecoverySubscriber(mockEventBus, mockProjectDbService);
  });

  describe('lifecycle hooks', () => {
    it('subscribes to alarm_normalized on module init', () => {
      subscriber.onModuleInit();
      expect(mockEventBus.on).toHaveBeenCalledWith('alarm_normalized', expect.any(Function));
    });

    it('does not subscribe when event bus is absent', () => {
      const sub = new AlarmRecoverySubscriber(undefined, mockProjectDbService);
      expect(() => sub.onModuleInit()).not.toThrow();
    });

    it('unsubscribes and tolerates missing event bus on destroy', () => {
      subscriber.onModuleInit();
      subscriber.onModuleDestroy();
      expect(mockEventBus.off).toHaveBeenCalledWith('alarm_normalized', expect.any(Function));

      const sub = new AlarmRecoverySubscriber(undefined, mockProjectDbService);
      expect(() => sub.onModuleDestroy()).not.toThrow();
    });
  });

  describe('guard clauses', () => {
    beforeEach(() => {
      subscriber.onModuleInit();
    });

    it('skips when project database service is not available', async () => {
      const sub = new AlarmRecoverySubscriber(mockEventBus, undefined);
      sub.onModuleInit();
      const captured = (sub as any).handleNormalized.bind(sub);
      // Re-register through our bus to capture handler
      handler = null;
      sub.onModuleInit();
      await handler!(normalizedEvent());
      expect(mockProjectDbService.getSystemDb).not.toHaveBeenCalled();
      expect(typeof captured).toBe('function');
    });

    it('skips when projectId is missing', async () => {
      await handler!(normalizedEvent({ projectId: '' }));
      expect(mockProjectDbService.getSystemDb).not.toHaveBeenCalled();
      expect(mockRecordRepo.find).not.toHaveBeenCalled();
    });

    it('returns without saving when no active alarm records exist', async () => {
      mockRecordRepo.find.mockResolvedValue([]);
      await handler!(normalizedEvent());
      expect(mockProjectDbService.getSystemDb).toHaveBeenCalledWith('proj-001');
      expect(mockRecordRepo.find).toHaveBeenCalledWith({
        where: {
          tagId: 'tag-001',
          projectId: 'proj-001',
          status: expect.any(Object),
          isActive: true,
        },
      });
      expect(mockRecordRepo.save).not.toHaveBeenCalled();
      expect(mockEventBus.emit).not.toHaveBeenCalled();
    });

    it('swallows errors raised while loading the project database', async () => {
      mockProjectDbService.getSystemDb.mockRejectedValue(new Error('db offline'));
      await expect(handler!(normalizedEvent())).resolves.toBeUndefined();
      expect(mockRecordRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('recovery state transitions', () => {
    beforeEach(() => {
      subscriber.onModuleInit();
    });

    const makeRecord = (overrides: Partial<any> = {}) => ({
      id: 'rec-1',
      tagId: 'tag-001',
      deviceId: 'device-001',
      projectId: 'proj-001',
      ruleId: 'rule-1',
      status: AlarmStatus.ACTIVE,
      isActive: true,
      ...overrides,
    });

    it('recovers active and acknowledged records when autoClear is true', async () => {
      const active = makeRecord({ id: 'rec-1' });
      const acked = makeRecord({ id: 'rec-2', status: AlarmStatus.ACKNOWLEDGED });
      mockRecordRepo.find.mockResolvedValue([active, acked]);
      mockRuleRepo.find.mockResolvedValue([
        { id: 'rule-1', name: 'High temp', autoClear: true },
      ]);

      await handler!(normalizedEvent({ value: 25.5 }));

      expect(mockRecordRepo.save).toHaveBeenCalledTimes(1);
      const saved = mockRecordRepo.save.mock.calls[0][0];
      expect(saved).toHaveLength(2);
      for (const record of saved) {
        expect(record.status).toBe(AlarmStatus.CLEARED);
        expect(record.isActive).toBe(false);
        expect(record.clearedBy).toBe('auto');
        expect(record.clearReason).toBe('auto');
        expect(record.recoveredValue).toBe('25.5');
        expect(record.dispositionType).toBe('alarm.cleared');
        expect(record.clearedAt).toBeInstanceOf(Date);
        expect(record.recoveredAt).toBeInstanceOf(Date);
      }
      expect(mockEventBus.emit).toHaveBeenCalledTimes(2);
      expect(mockEventBus.emit).toHaveBeenCalledWith(
        'alarm.recovered',
        expect.objectContaining({
          recordId: 'rec-1',
          projectId: 'proj-001',
          ruleId: 'rule-1',
          ruleName: 'High temp',
          recoveredValue: '25.5',
        }),
      );
    });

    it('skips records whose rule has autoClear=false', async () => {
      const skipped = makeRecord({ id: 'rec-skip', ruleId: 'rule-manual' });
      const recovered = makeRecord({ id: 'rec-ok', ruleId: 'rule-auto' });
      mockRecordRepo.find.mockResolvedValue([skipped, recovered]);
      mockRuleRepo.find.mockResolvedValue([
        { id: 'rule-manual', name: 'Manual rule', autoClear: false },
        { id: 'rule-auto', name: 'Auto rule', autoClear: true },
      ]);

      await handler!(normalizedEvent());

      expect(mockRecordRepo.save).toHaveBeenCalledTimes(1);
      const saved = mockRecordRepo.save.mock.calls[0][0];
      expect(saved).toHaveLength(1);
      expect(saved[0].id).toBe('rec-ok');
      expect(skipped.status).toBe(AlarmStatus.ACTIVE);
      expect(mockEventBus.emit).toHaveBeenCalledTimes(1);
    });

    it('does not save or emit when every matching rule requires manual clear', async () => {
      mockRecordRepo.find.mockResolvedValue([makeRecord({ id: 'rec-1', ruleId: 'rule-manual' })]);
      mockRuleRepo.find.mockResolvedValue([{ id: 'rule-manual', name: 'M', autoClear: false }]);

      await handler!(normalizedEvent());

      expect(mockRecordRepo.save).not.toHaveBeenCalled();
      expect(mockEventBus.emit).not.toHaveBeenCalled();
    });

    it('recovers records without ruleId without querying rules', async () => {
      const orphan = makeRecord({ id: 'rec-orphan', ruleId: undefined });
      mockRecordRepo.find.mockResolvedValue([orphan]);

      await handler!(normalizedEvent({ value: 0 }));

      expect(mockRuleRepo.find).not.toHaveBeenCalled();
      expect(mockRecordRepo.save).toHaveBeenCalledTimes(1);
      expect(orphan.recoveredValue).toBe('0');
      expect(mockEventBus.emit).toHaveBeenCalledWith(
        'alarm.recovered',
        expect.objectContaining({
          recordId: 'rec-orphan',
          tagId: 'tag-001',
          deviceId: 'device-001',
          ruleId: undefined,
          ruleName: undefined,
        }),
      );
    });

    it('falls back to event identifiers when record fields are empty', async () => {
      const record = makeRecord({ id: 'rec-x', tagId: null, deviceId: null, ruleId: 'rule-1' });
      mockRecordRepo.find.mockResolvedValue([record]);
      mockRuleRepo.find.mockResolvedValue([{ id: 'rule-1', name: 'R', autoClear: true }]);

      await handler!(normalizedEvent({ tagId: 'tag-event', deviceId: 'dev-event' }));

      expect(mockEventBus.emit).toHaveBeenCalledWith(
        'alarm.recovered',
        expect.objectContaining({ tagId: 'tag-event', deviceId: 'dev-event' }),
      );
    });

    it('still persists recovered records when event bus is absent', async () => {
      const sub = new AlarmRecoverySubscriber(undefined, mockProjectDbService);
      // Trigger via private method since no bus handler gets registered
      mockRecordRepo.find.mockResolvedValue([makeRecord({ id: 'rec-1' })]);
      mockRuleRepo.find.mockResolvedValue([]);

      await (sub as any).handleNormalized(normalizedEvent());

      expect(mockRecordRepo.save).toHaveBeenCalledTimes(1);
    });

    it('ignores filter when projectDbService returns malformed datasource', async () => {
      mockProjectDbService.getSystemDb.mockResolvedValue({
        getRepository: jest.fn(() => null),
      });
      await expect(handler!(normalizedEvent())).resolves.toBeUndefined();
      expect(mockRecordRepo.save).not.toHaveBeenCalled();
    });
  });
});
