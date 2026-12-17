// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

// ─────────────────────────────────────────────────────────────────────────────
// Mock decorators / guards so the controller class definition has no side effects
// ─────────────────────────────────────────────────────────────────────────────
jest.mock('@nestjs/swagger', () => {
  const noop = () => (target: any, key?: string, descriptor?: any) => descriptor ?? target;
  return {
    ApiTags: (..._tags: string[]) => noop(),
    ApiOperation: (_opts: any) => noop(),
    ApiBearerAuth: () => noop(),
  };
});

jest.mock('@ss-node/ss-core', () => ({
  JwtAuthGuard: class {},
}));

jest.mock('../trend-query-scheme.service', () => ({
  TrendQuerySchemeService: class {},
}));

jest.mock('../../entities/trend-query-scheme.entity', () => ({
  TrendQueryScheme: class {},
}));

import { TrendQuerySchemeController } from '../trend-query-scheme.controller';

describe('TrendQuerySchemeController', () => {
  let controller: TrendQuerySchemeController;
  let mockService: {
    list: jest.Mock;
    getById: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };

  const sampleScheme = {
    id: 'scheme-001',
    name: 'Pressure trend',
    projectId: 'proj-001',
    deviceId: 'dev-001',
    tagIds: ['tag-001'],
  };

  beforeEach(() => {
    mockService = {
      list: jest.fn(),
      getById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    };
    controller = new TrendQuerySchemeController(mockService as any);
  });

  // ──────── list ────────
  it('TC-TQS-001: list should delegate projectId to the service', async () => {
    const schemes = [sampleScheme];
    mockService.list.mockResolvedValue(schemes);

    const result = await controller.list('proj-001');

    expect(mockService.list).toHaveBeenCalledWith('proj-001', undefined);
    expect(result).toBe(schemes);
  });

  it('TC-TQS-002: list should forward the optional scene filter', async () => {
    mockService.list.mockResolvedValue([]);

    await controller.list('proj-001', 'overview');

    expect(mockService.list).toHaveBeenCalledWith('proj-001', 'overview');
  });

  it('TC-TQS-003: list should propagate service errors', async () => {
    mockService.list.mockRejectedValue(new Error('list failed'));

    await expect(controller.list('proj-001')).rejects.toThrow('list failed');
  });

  // ──────── getById ────────
  it('TC-TQS-010: getById should delegate the scheme id to the service', async () => {
    mockService.getById.mockResolvedValue(sampleScheme);

    const result = await controller.getById('scheme-001');

    expect(mockService.getById).toHaveBeenCalledWith('scheme-001');
    expect(result).toBe(sampleScheme);
  });

  it('TC-TQS-011: getById should propagate a not-found error from the service', async () => {
    mockService.getById.mockRejectedValue(new Error('Scheme not found'));

    await expect(controller.getById('missing')).rejects.toThrow('Scheme not found');
  });

  // ──────── create ────────
  it('TC-TQS-020: create should pass the dto and resolved createdBy to the service', async () => {
    const dto = { name: 'New scheme', projectId: 'proj-001', deviceId: 'dev-001', tagIds: [] };
    mockService.create.mockResolvedValue(sampleScheme);

    const result = await controller.create(dto as any, { user: { username: 'alice' } });

    expect(mockService.create).toHaveBeenCalledWith(dto, 'alice');
    expect(result).toBe(sampleScheme);
  });

  it('TC-TQS-021: create should fall back to user.id when username is absent', async () => {
    const dto = { name: 'New scheme', projectId: 'proj-001', deviceId: 'dev-001', tagIds: [] };
    mockService.create.mockResolvedValue(sampleScheme);

    await controller.create(dto as any, { user: { id: 'user-42' } });

    expect(mockService.create).toHaveBeenCalledWith(dto, 'user-42');
  });

  it('TC-TQS-022: create should use undefined createdBy when req.user is missing', async () => {
    const dto = { name: 'New scheme', projectId: 'proj-001', deviceId: 'dev-001', tagIds: [] };
    mockService.create.mockResolvedValue(sampleScheme);

    await controller.create(dto as any, {});

    expect(mockService.create).toHaveBeenCalledWith(dto, undefined);
  });

  it('TC-TQS-023: create should propagate service errors', async () => {
    const dto = { name: 'New scheme', projectId: 'proj-001', deviceId: 'dev-001', tagIds: [] };
    mockService.create.mockRejectedValue(new Error('create failed'));

    await expect(controller.create(dto as any, { user: { username: 'alice' } })).rejects.toThrow(
      'create failed',
    );
  });

  // ──────── update ────────
  it('TC-TQS-030: update should delegate id and dto to the service', async () => {
    const dto = { name: 'Renamed' };
    mockService.update.mockResolvedValue(sampleScheme);

    const result = await controller.update('scheme-001', dto as any);

    expect(mockService.update).toHaveBeenCalledWith('scheme-001', dto);
    expect(result).toBe(sampleScheme);
  });

  it('TC-TQS-031: update should propagate service errors', async () => {
    mockService.update.mockRejectedValue(new Error('update failed'));

    await expect(controller.update('scheme-001', {})).rejects.toThrow('update failed');
  });

  // ──────── delete ────────
  it('TC-TQS-040: delete should delegate to the service and return success', async () => {
    mockService.delete.mockResolvedValue(undefined);

    const result = await controller.delete('scheme-001');

    expect(mockService.delete).toHaveBeenCalledWith('scheme-001');
    expect(result).toEqual({ success: true });
  });

  it('TC-TQS-041: delete should propagate service errors', async () => {
    mockService.delete.mockRejectedValue(new Error('delete failed'));

    await expect(controller.delete('scheme-001')).rejects.toThrow('delete failed');
  });
});
