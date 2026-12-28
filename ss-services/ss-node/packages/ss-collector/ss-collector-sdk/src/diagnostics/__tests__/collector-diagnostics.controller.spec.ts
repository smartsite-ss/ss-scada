// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('../collector-diagnostics.service', () => ({
  CollectorDiagnosticsService: class {},
}));

import { CollectorDiagnosticsController } from '../collector-diagnostics.controller';

describe('CollectorDiagnosticsController', () => {
  let controller: CollectorDiagnosticsController;
  let mockService: any;

  beforeEach(() => {
    mockService = {
      runFullDiagnosis: jest.fn(),
      checkTagReadability: jest.fn(),
      checkPluginHealth: jest.fn(),
    };
    controller = new CollectorDiagnosticsController(mockService);
  });

  it('diagnoses a device and wraps the report in the response envelope', async () => {
    const report = { deviceId: 'dev-1', overall: 'healthy', checks: [] };
    mockService.runFullDiagnosis.mockResolvedValue(report);

    await expect(controller.diagnoseDevice('dev-1')).resolves.toEqual({
      code: 0,
      data: report,
      message: 'ok',
    });
    expect(mockService.runFullDiagnosis).toHaveBeenCalledWith('dev-1');
  });

  it('propagates device diagnosis failures', async () => {
    mockService.runFullDiagnosis.mockRejectedValue(new Error('device unreachable'));
    await expect(controller.diagnoseDevice('dev-1')).rejects.toThrow('device unreachable');
  });

  it('diagnoses a tag readability check', async () => {
    const result = { tagId: 'tag-1', readable: true, quality: 'good' };
    mockService.checkTagReadability.mockResolvedValue(result);

    await expect(controller.diagnoseTag('tag-1')).resolves.toEqual({
      code: 0,
      data: result,
      message: 'ok',
    });
    expect(mockService.checkTagReadability).toHaveBeenCalledWith('tag-1');
  });

  it('propagates tag diagnosis failures', async () => {
    mockService.checkTagReadability.mockRejectedValue(new Error('tag missing'));
    await expect(controller.diagnoseTag('tag-1')).rejects.toThrow('tag missing');
  });

  it('checks protocol plugin health', async () => {
    const health = { protocol: 'modbus', healthy: true, files: 3 };
    mockService.checkPluginHealth.mockResolvedValue(health);

    await expect(controller.diagnosePlugin('modbus')).resolves.toEqual({
      code: 0,
      data: health,
      message: 'ok',
    });
    expect(mockService.checkPluginHealth).toHaveBeenCalledWith('modbus');
  });

  it('propagates plugin diagnosis failures', async () => {
    mockService.checkPluginHealth.mockRejectedValue(new Error('unsupported protocol'));
    await expect(controller.diagnosePlugin('unknown')).rejects.toThrow('unsupported protocol');
  });

  it('runs a full diagnosis with the optional deviceId from the body', async () => {
    const report = { overall: 'degraded', devices: [] };
    mockService.runFullDiagnosis.mockResolvedValue(report);

    await expect(controller.runFullDiagnosis('dev-2')).resolves.toEqual({
      code: 0,
      data: report,
      message: 'ok',
    });
    expect(mockService.runFullDiagnosis).toHaveBeenCalledWith('dev-2');
  });

  it('runs a full system diagnosis when deviceId is omitted', async () => {
    mockService.runFullDiagnosis.mockResolvedValue({ overall: 'healthy' });
    await controller.runFullDiagnosis(undefined);
    expect(mockService.runFullDiagnosis).toHaveBeenCalledWith(undefined);
  });

  it('propagates full diagnosis failures', async () => {
    mockService.runFullDiagnosis.mockRejectedValue(new Error('diagnostics failed'));
    await expect(controller.runFullDiagnosis()).rejects.toThrow('diagnostics failed');
  });
});
