// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('@nestjs/swagger', () => {
  const deco = (): any => (target: any, _key?: string, descriptor?: any) => descriptor ?? target;
  return {
    ApiTags: () => deco(),
    ApiBearerAuth: () => deco(),
    ApiOperation: () => deco(),
    ApiQuery: () => deco(),
  };
});

jest.mock('@ss-node/ss-core', () => ({
  JwtAuthGuard: class {},
  RolesGuard: class {},
  Roles: () => () => undefined,
  UserRole: { ADMIN: 'admin', USER: 'user', VIEWER: 'viewer' },
}));

jest.mock('../setup/setup.service', () => ({ SetupService: class {} }));
jest.mock('../info/system-info.service', () => ({ SystemInfoService: class {} }));
jest.mock('../monitor/resource-monitor.service', () => ({ ResourceMonitorService: class {} }));

import { SetupController } from '../setup/setup.controller';
import { SystemInfoController } from '../info/system-info.controller';
import { ResourceMonitorController } from '../monitor/resource-monitor.controller';

describe('SetupController', () => {
  let controller: SetupController;
  let mockService: any;

  beforeEach(() => {
    mockService = {
      getSetupStatus: jest.fn(),
      createAdminAccount: jest.fn(),
      setupBasicConfig: jest.fn(),
      setupDataConfig: jest.fn(),
      completeSetup: jest.fn(),
    };
    controller = new SetupController(mockService);
  });

  it('returns the current setup status', async () => {
    mockService.getSetupStatus.mockResolvedValue({ completed: false, currentStep: 1 });
    await expect(controller.getStatus()).resolves.toEqual({ completed: false, currentStep: 1 });
  });

  it('forwards step 1 admin account payload', async () => {
    const payload = { username: 'admin', password: 'secret', email: 'a@b.c' } as any;
    mockService.createAdminAccount.mockResolvedValue({ success: true });
    await expect(controller.createAdminAccount(payload)).resolves.toEqual({ success: true });
    expect(mockService.createAdminAccount).toHaveBeenCalledWith(payload);
  });

  it('forwards step 2 and step 3 payloads', async () => {
    const step2 = { systemName: 'Plant' } as any;
    const step3 = { storageType: 'influxdb' } as any;
    mockService.setupBasicConfig.mockResolvedValue({ ok: true });
    mockService.setupDataConfig.mockResolvedValue({ ok: true });

    await controller.setupBasicConfig(step2);
    await controller.setupDataConfig(step3);

    expect(mockService.setupBasicConfig).toHaveBeenCalledWith(step2);
    expect(mockService.setupDataConfig).toHaveBeenCalledWith(step3);
  });

  it('completes setup and propagates step errors', async () => {
    mockService.completeSetup.mockResolvedValue({ completed: true });
    await expect(controller.completeSetup()).resolves.toEqual({ completed: true });

    mockService.setupDataConfig.mockRejectedValue(new Error('invalid connection'));
    await expect(controller.setupDataConfig({} as any)).rejects.toThrow('invalid connection');
  });
});

describe('SystemInfoController', () => {
  it('delegates to the system info service and propagates errors', async () => {
    const mockService: any = { getInfo: jest.fn().mockResolvedValue({ version: '1.0.0' }) };
    const controller = new SystemInfoController(mockService);

    await expect(controller.getInfo()).resolves.toEqual({ version: '1.0.0' });

    mockService.getInfo.mockRejectedValue(new Error('host info unavailable'));
    await expect(controller.getInfo()).rejects.toThrow('host info unavailable');
  });
});

describe('ResourceMonitorController', () => {
  let controller: ResourceMonitorController;
  let mockService: any;

  beforeEach(() => {
    mockService = {
      getLatest: jest.fn(),
      getHistory: jest.fn(),
    };
    controller = new ResourceMonitorController(mockService);
  });

  it('returns the latest resource snapshot', async () => {
    mockService.getLatest.mockResolvedValue({ cpu: 10 });
    await expect(controller.getLatest()).resolves.toEqual({ cpu: 10 });
  });

  it('parses positive hour values for history queries', async () => {
    mockService.getHistory.mockResolvedValue([]);
    await controller.getHistory('12');
    expect(mockService.getHistory).toHaveBeenCalledWith(12);
  });

  it('defaults to 24 hours for undefined, empty and non-numeric input', async () => {
    mockService.getHistory.mockResolvedValue([]);
    for (const raw of [undefined as any, '', 'abc', '0']) {
      await controller.getHistory(raw);
      expect(mockService.getHistory).toHaveBeenLastCalledWith(24);
    }
  });

  it('accepts numeric prefixes and negative values from parseInt', async () => {
    mockService.getHistory.mockResolvedValue([]);
    await controller.getHistory('7abc');
    expect(mockService.getHistory).toHaveBeenLastCalledWith(7);
    await controller.getHistory('-5');
    expect(mockService.getHistory).toHaveBeenLastCalledWith(-5);
  });

  it('propagates service errors', async () => {
    mockService.getLatest.mockRejectedValue(new Error('collector down'));
    await expect(controller.getLatest()).rejects.toThrow('collector down');
  });
});
