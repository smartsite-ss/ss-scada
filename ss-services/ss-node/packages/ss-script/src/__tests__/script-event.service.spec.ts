// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

// ============================================================
// Mock external service packages to avoid their dependency chains
// ============================================================
// @nestjs/typeorm loads uuid@9 ESM which jest cannot parse on this machine
jest.mock('@nestjs/typeorm', () => ({
  getRepositoryToken: () => 'SCRIPT_REPOSITORY',
  InjectRepository: () => () => {},
  TypeOrmModule: { forFeature: () => class {}, forRoot: () => class {} },
}));

// Stub @ss-node/ss-core so loading script.entity does not pull in the whole
// ss-core module tree (which imports TypeOrmModule.forFeature and uuid@9 ESM)
jest.mock('@ss-node/ss-core', () => ({
  ProjectScopedEntity: class {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    projectId: string;
  },
  BaseEntity: class {},
  EventBusService: class {},
  EventBusModule: class {},
  CacheModule: class {},
}));

jest.mock('@ss-node/ss-datatag', () => ({
  DataTagService: jest.fn().mockImplementation(() => ({ findById: jest.fn() })),
  DatatagModule: class {},
  DataTag: class {},
}));
jest.mock('@ss-node/ss-alarm', () => ({
  AlarmService: jest.fn().mockImplementation(() => ({ acknowledgeAlarm: jest.fn() })),
  AlarmModule: class {},
}));
jest.mock('@ss-node/ss-storage-influx', () => ({
  DataQueryService: jest.fn().mockImplementation(() => ({ queryTrendData: jest.fn() })),
  DataModule: class {},
  InterpolationType: { RAW: 'raw', LINEAR: 'linear', STEP: 'step' },
}));

import { ScriptEventService } from '../script-event.service';
import { Script, ScriptStatus, ScriptTriggerType } from '../entities/script.entity';

type Handler = (payload: any) => void;

function createMockRepo() {
  return { find: jest.fn() };
}

function createMockEngine() {
  return {
    execute: jest.fn().mockResolvedValue({ success: true, durationMs: 0, memoryUsedMb: 0 }),
  };
}

function createMockApi() {
  return { getApiProvider: jest.fn().mockReturnValue({ readTag: jest.fn() }) };
}

function createMockEventBus() {
  const handlers = new Map<string, Handler>();
  return {
    handlers,
    on: jest.fn((event: string, handler: Handler) => {
      handlers.set(event, handler);
    }),
    emit: jest.fn(),
  };
}

function makeScript(overrides: Partial<Script> = {}): Script {
  return {
    id: 'script-001',
    name: 'startup-script',
    description: '',
    code: 'return 1;',
    status: ScriptStatus.ACTIVE,
    triggerType: ScriptTriggerType.EVENT,
    triggerConfig: '{"event":"system.startup"}',
    allowNetwork: false,
    allowFileSystem: false,
    timeoutMs: 5000,
    memoryLimitMb: 128,
    projectId: 'project-001',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('ScriptEventService', () => {
  let repo: ReturnType<typeof createMockRepo>;
  let engine: ReturnType<typeof createMockEngine>;
  let api: ReturnType<typeof createMockApi>;
  let eventBus: ReturnType<typeof createMockEventBus>;
  let service: ScriptEventService;

  beforeEach(() => {
    jest.clearAllMocks();
    repo = createMockRepo();
    engine = createMockEngine();
    api = createMockApi();
    eventBus = createMockEventBus();
    service = new ScriptEventService(repo as any, engine as any, api as any, eventBus as any);
  });

  // ==================== constructor / listeners ====================
  describe('constructor', () => {
    it('TC-SCR-EVT-001: should register listeners for all five event types including system.startup', () => {
      const registered = eventBus.on.mock.calls.map((c) => c[0]);
      expect(registered).toEqual([
        'alarm.triggered',
        'alarm.cleared',
        'tag.change',
        'device.status',
        'system.startup',
      ]);
    });
  });

  // ==================== onApplicationBootstrap ====================
  describe('onApplicationBootstrap', () => {
    it('TC-SCR-EVT-002: should load event scripts before emitting system.startup', async () => {
      const startupScript = makeScript();
      repo.find.mockResolvedValue([startupScript]);

      await service.onApplicationBootstrap();

      expect(repo.find).toHaveBeenCalledWith({
        where: { triggerType: ScriptTriggerType.EVENT, status: ScriptStatus.ACTIVE },
      });
      expect(eventBus.emit).toHaveBeenCalledWith('system.startup', expect.any(Object));
      expect(service.getEventScripts()).toEqual({ 'system.startup': ['startup-script'] });
    });

    it('TC-SCR-EVT-003: should execute startup scripts when system.startup is emitted', async () => {
      const startupScript = makeScript();
      repo.find.mockResolvedValue([startupScript]);

      await service.onApplicationBootstrap();
      await Promise.resolve(); // flush fire-and-forget handleEvent chain

      const startupHandler = eventBus.handlers.get('system.startup')!;
      startupHandler({ timestamp: 'test' });
      await Promise.resolve();

      expect(engine.execute).toHaveBeenCalledWith(
        startupScript,
        expect.objectContaining({
          event: 'system.startup',
          startupData: { timestamp: 'test' },
          apiProvider: expect.any(Object),
        }),
      );
    });

    it('TC-SCR-EVT-004: should not emit startup event when loading fails', async () => {
      repo.find.mockRejectedValue(new Error('db down'));

      await expect(service.onApplicationBootstrap()).resolves.toBeUndefined();

      expect(eventBus.emit).not.toHaveBeenCalled();
      expect(service.getEventScripts()).toEqual({});
    });

    it('TC-SCR-EVT-005: should still execute other event scripts after bootstrap', async () => {
      const alarmScript = makeScript({
        id: 'script-alarm',
        name: 'alarm-script',
        triggerConfig: '{"event":"alarm.triggered"}',
      });
      repo.find.mockResolvedValue([alarmScript]);

      await service.onApplicationBootstrap();

      const alarmHandler = eventBus.handlers.get('alarm.triggered')!;
      alarmHandler({ id: 'alarm-1' });
      await Promise.resolve();

      expect(engine.execute).toHaveBeenCalledWith(
        alarmScript,
        expect.objectContaining({ event: 'alarm.triggered', alarmData: { id: 'alarm-1' } }),
      );
    });
  });

  // ==================== loadEventScripts ====================
  describe('loadEventScripts', () => {
    it('TC-SCR-EVT-006: should filter by projectId when provided', async () => {
      repo.find.mockResolvedValue([]);

      await service.loadEventScripts('project-002');

      expect(repo.find).toHaveBeenCalledWith({
        where: {
          triggerType: ScriptTriggerType.EVENT,
          status: ScriptStatus.ACTIVE,
          projectId: 'project-002',
        },
      });
    });

    it('TC-SCR-EVT-007: should skip scripts with invalid triggerConfig', async () => {
      repo.find.mockResolvedValue([makeScript({ triggerConfig: 'not-json' })]);

      await service.loadEventScripts();

      expect(service.getEventScripts()).toEqual({});
    });

    it('TC-SCR-EVT-008: should group scripts by their declared event type', async () => {
      repo.find.mockResolvedValue([
        makeScript({ id: 's1', name: 'a', triggerConfig: '{"event":"tag.change"}' }),
        makeScript({ id: 's2', name: 'b', triggerConfig: '{"event":"tag.change"}' }),
        makeScript({ id: 's3', name: 'c', triggerConfig: '{"event":"device.status"}' }),
      ]);

      await service.loadEventScripts();

      const scripts = service.getEventScripts() as Record<string, string[]>;
      expect(scripts['tag.change']).toEqual(['a', 'b']);
      expect(scripts['device.status']).toEqual(['c']);
      expect(scripts['system.startup']).toBeUndefined();
    });
  });
});
