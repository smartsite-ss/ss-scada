// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('@ss-node/ss-sdk', () => ({
  AlarmLevel: { INFO: 'info', WARNING: 'warning', ERROR: 'error', CRITICAL: 'critical' },
  AlarmStatus: { ACTIVE: 'active', ACKNOWLEDGED: 'acknowledged', CLEARED: 'cleared', SHELVED: 'shelved' },
  AlarmCondition: {},
  DataQuality: {},
  DeviceStatus: {},
  DeviceType: {},
  SortOrder: { ASC: 'ASC', DESC: 'DESC' },
  PaginationDto: class {},
}));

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

jest.mock('@ss-node/ss-collector-sdk', () => ({
  PluginRegistry: class {},
  PipelineModule: class {},
  PERSIST_WRITER: 'PERSIST_WRITER',
}));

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
  ProjectScopedEntity: class {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    projectId: string;
  },
}));

import { NotFoundException } from '@nestjs/common';
import { AlarmGroupController } from '../alarm-group.controller';

describe('AlarmGroupController', () => {
  let controller: AlarmGroupController;
  let mockGroupService: any;

  beforeEach(() => {
    mockGroupService = {
      createGroup: jest.fn(),
      findAllGroups: jest.fn(),
      getGroupTree: jest.fn(),
      findOneGroup: jest.fn(),
      updateGroup: jest.fn(),
      removeGroup: jest.fn(),
      batchAcknowledge: jest.fn(),
    };
    controller = new AlarmGroupController(mockGroupService);
  });

  describe('createGroup', () => {
    it('injects the route projectId into the service payload', async () => {
      const dto = { name: 'Critical', sortOrder: 2 };
      mockGroupService.createGroup.mockResolvedValue({ id: 'g-1', ...dto });
      const result = await controller.createGroup('proj-1', dto);
      expect(mockGroupService.createGroup).toHaveBeenCalledWith({
        name: 'Critical',
        sortOrder: 2,
        projectId: 'proj-1',
      });
      expect(result).toEqual({ id: 'g-1', name: 'Critical', sortOrder: 2 });
      expect(dto).toEqual({ name: 'Critical', sortOrder: 2 });
    });

    it('route projectId overrides any projectId supplied in body', () => {
      controller.createGroup('proj-route', { projectId: 'proj-body', name: 'A' });
      expect(mockGroupService.createGroup).toHaveBeenCalledWith({
        projectId: 'proj-route',
        name: 'A',
      });
    });

    it('accepts an empty body and propagates service errors', () => {
      mockGroupService.createGroup.mockRejectedValue(new Error('duplicate name'));
      expect(() => controller.createGroup('proj-1', {})).rejects.toThrow('duplicate name');
      expect(mockGroupService.createGroup).toHaveBeenCalledWith({ projectId: 'proj-1' });
    });
  });

  describe('read endpoints', () => {
    it('forwards projectId to findAllGroups', async () => {
      mockGroupService.findAllGroups.mockResolvedValue([{ id: 'g-1' }]);
      await expect(controller.findAllGroups('proj-1')).resolves.toEqual([{ id: 'g-1' }]);
      expect(mockGroupService.findAllGroups).toHaveBeenCalledWith('proj-1');
    });

    it('forwards projectId to getGroupTree', async () => {
      mockGroupService.getGroupTree.mockResolvedValue([]);
      await expect(controller.getGroupTree('proj-2')).resolves.toEqual([]);
      expect(mockGroupService.getGroupTree).toHaveBeenCalledWith('proj-2');
    });

    it('forwards alarmGroupId to findOneGroup', async () => {
      mockGroupService.findOneGroup.mockResolvedValue({ id: 'g-9' });
      await expect(controller.findOneGroup('g-9')).resolves.toEqual({ id: 'g-9' });
      expect(mockGroupService.findOneGroup).toHaveBeenCalledWith('g-9');
    });

    it('propagates NotFoundException from findOneGroup', async () => {
      mockGroupService.findOneGroup.mockRejectedValue(new NotFoundException('missing'));
      await expect(controller.findOneGroup('missing')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateGroup and removeGroup', () => {
    it('forwards id and patch body to updateGroup', async () => {
      const dto = { name: 'Renamed', sortOrder: 0 };
      mockGroupService.updateGroup.mockResolvedValue({ id: 'g-1', ...dto });
      await controller.updateGroup('g-1', dto);
      expect(mockGroupService.updateGroup).toHaveBeenCalledWith('g-1', dto);
    });

    it('accepts an empty patch body', async () => {
      mockGroupService.updateGroup.mockResolvedValue({ id: 'g-1' });
      await controller.updateGroup('g-1', {});
      expect(mockGroupService.updateGroup).toHaveBeenCalledWith('g-1', {});
    });

    it('propagates errors from updateGroup', () => {
      mockGroupService.updateGroup.mockRejectedValue(new Error('conflict'));
      expect(() => controller.updateGroup('g-1', { name: 'x' })).rejects.toThrow('conflict');
    });

    it('forwards id to removeGroup', async () => {
      mockGroupService.removeGroup.mockResolvedValue(undefined);
      await expect(controller.removeGroup('g-1')).resolves.toBeUndefined();
      expect(mockGroupService.removeGroup).toHaveBeenCalledWith('g-1');
    });
  });

  describe('batchAcknowledge', () => {
    it('uses the authenticated user id from the request', async () => {
      mockGroupService.batchAcknowledge.mockResolvedValue(3);
      await expect(
        controller.batchAcknowledge('g-1', { user: { id: 'user-42' } }),
      ).resolves.toBe(3);
      expect(mockGroupService.batchAcknowledge).toHaveBeenCalledWith('g-1', 'user-42');
    });

    it('falls back to system when request user is missing', () => {
      controller.batchAcknowledge('g-1', {});
      expect(mockGroupService.batchAcknowledge).toHaveBeenCalledWith('g-1', 'system');
    });

    it('falls back to system when user id is empty', () => {
      controller.batchAcknowledge('g-1', { user: { id: '' } });
      expect(mockGroupService.batchAcknowledge).toHaveBeenCalledWith('g-1', 'system');
    });

    it('propagates service errors', () => {
      mockGroupService.batchAcknowledge.mockRejectedValue(new NotFoundException('no group'));
      expect(() => controller.batchAcknowledge('missing', { user: { id: 'u1' } })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
