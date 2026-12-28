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
  ProjectScopedEntity: class {},
}));

jest.mock('../dashboard/dashboard.service', () => ({ DashboardService: class {} }));
jest.mock('../export/data-export.service', () => ({ DataExportService: class {} }));

import { DashboardController } from '../dashboard/dashboard.controller';
import { DataExportController } from '../export/data-export.controller';

describe('DashboardController', () => {
  let controller: DashboardController;
  let mockService: any;

  beforeEach(() => {
    mockService = { getSummary: jest.fn().mockResolvedValue({ stats: {} }) };
    controller = new DashboardController(mockService);
  });

  it('defaults refresh to false and forwards projectId', async () => {
    await controller.getSummary('proj-1');
    expect(mockService.getSummary).toHaveBeenCalledWith('proj-1', false, undefined);
  });

  it('maps refresh="true" to true only for the exact string', async () => {
    await controller.getSummary('proj-1', 'true');
    expect(mockService.getSummary).toHaveBeenLastCalledWith('proj-1', true, undefined);

    await controller.getSummary('proj-1', 'TRUE');
    expect(mockService.getSummary).toHaveBeenLastCalledWith('proj-1', false, undefined);

    await controller.getSummary('proj-1', '1');
    expect(mockService.getSummary).toHaveBeenLastCalledWith('proj-1', false, undefined);
  });

  it('forwards the authenticated user roleId when present', async () => {
    await controller.getSummary('proj-1', 'true', { user: { roleId: 'role-admin' } });
    expect(mockService.getSummary).toHaveBeenCalledWith('proj-1', true, 'role-admin');
  });

  it('tolerates a request object without user', async () => {
    await controller.getSummary('proj-1', undefined, {});
    expect(mockService.getSummary).toHaveBeenCalledWith('proj-1', false, undefined);
  });

  it('propagates service errors', async () => {
    mockService.getSummary.mockRejectedValue(new Error('aggregation failed'));
    await expect(controller.getSummary('proj-1')).rejects.toThrow('aggregation failed');
  });
});

describe('DataExportController', () => {
  let controller: DataExportController;
  let mockService: any;

  function makeRes() {
    return {
      setHeader: jest.fn(),
      send: jest.fn(),
      write: jest.fn(),
      end: jest.fn(),
    } as any;
  }

  beforeEach(() => {
    mockService = {
      exportToResult: jest.fn(),
      exportStream: jest.fn(),
    };
    controller = new DataExportController(mockService);
  });

  describe('exportCSV', () => {
    it('forces csv format even when filters specify another format', async () => {
      mockService.exportToResult.mockResolvedValue({ filename: 'a.csv', rowCount: 3, data: 'a,b' });
      const res = makeRes();
      const filters = { deviceIds: ['d1'], format: 'excel' } as any;

      await controller.exportCSV(filters, res);

      expect(mockService.exportToResult).toHaveBeenCalledWith({
        deviceIds: ['d1'],
        format: 'csv',
      });
      expect(filters.format).toBe('excel');
    });

    it('sets CSV response headers and sends payload', async () => {
      mockService.exportToResult.mockResolvedValue({ filename: 'alarms.csv', rowCount: 2, data: 'x,y' });
      const res = makeRes();

      await controller.exportCSV({} as any, res);

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/csv; charset=utf-8');
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="alarms.csv"',
      );
      expect(res.setHeader).toHaveBeenCalledWith('X-Row-Count', '2');
      expect(res.send).toHaveBeenCalledWith('x,y');
    });

    it('serializes zero row count as "0"', async () => {
      mockService.exportToResult.mockResolvedValue({ filename: 'empty.csv', rowCount: 0, data: '' });
      const res = makeRes();
      await controller.exportCSV({} as any, res);
      expect(res.setHeader).toHaveBeenCalledWith('X-Row-Count', '0');
      expect(res.send).toHaveBeenCalledWith('');
    });

    it('does not write headers when export fails', async () => {
      mockService.exportToResult.mockRejectedValue(new Error('db read failed'));
      const res = makeRes();
      await expect(controller.exportCSV({} as any, res)).rejects.toThrow('db read failed');
      expect(res.setHeader).not.toHaveBeenCalled();
      expect(res.send).not.toHaveBeenCalled();
    });
  });

  describe('exportExcel', () => {
    it('forces excel format and sets Excel headers', async () => {
      mockService.exportToResult.mockResolvedValue({
        filename: 'data.xls',
        rowCount: 5,
        data: '<html/>',
      });
      const res = makeRes();

      await controller.exportExcel({ format: 'csv', projectId: 'p1' } as any, res);

      expect(mockService.exportToResult).toHaveBeenCalledWith({
        format: 'excel',
        projectId: 'p1',
      });
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Type',
        'application/vnd.ms-excel; charset=utf-8',
      );
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="data.xls"',
      );
      expect(res.setHeader).toHaveBeenCalledWith('X-Row-Count', '5');
      expect(res.send).toHaveBeenCalledWith('<html/>');
    });

    it('propagates export failures', async () => {
      mockService.exportToResult.mockRejectedValue(new Error('excel failed'));
      const res = makeRes();
      await expect(controller.exportExcel({} as any, res)).rejects.toThrow('excel failed');
      expect(res.send).not.toHaveBeenCalled();
    });
  });

  describe('exportStream', () => {
    it('streams chunks in order and ends the response', async () => {
      mockService.exportStream.mockImplementation(async function* () {
        yield 'line1\n';
        yield 'line2\n';
      });
      const res = makeRes();

      await controller.exportStream({ projectId: 'p1' } as any, res);

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/csv; charset=utf-8');
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        expect.stringMatching(/^attachment; filename="export_stream_\d+\.csv"$/),
      );
      expect(res.setHeader).toHaveBeenCalledWith('Transfer-Encoding', 'chunked');
      expect(res.write.mock.calls).toEqual([['line1\n'], ['line2\n']]);
      expect(res.end).toHaveBeenCalledTimes(1);
    });

    it('ends the response without writes for an empty stream', async () => {
      mockService.exportStream.mockImplementation(async function* () {
        // yields nothing
      });
      const res = makeRes();
      await controller.exportStream({} as any, res);
      expect(res.write).not.toHaveBeenCalled();
      expect(res.end).toHaveBeenCalledTimes(1);
    });

    it('forwards the original filter object to exportStream', async () => {
      mockService.exportStream.mockImplementation(async function* () {
        yield 'x';
      });
      const res = makeRes();
      const filters = { projectId: 'p1', limit: 100 };
      await controller.exportStream(filters as any, res);
      expect(mockService.exportStream).toHaveBeenCalledWith(filters);
    });

    it('propagates errors from the stream without calling end', async () => {
      mockService.exportStream.mockImplementation(async function* () {
        yield 'first';
        throw new Error('stream aborted');
      });
      const res = makeRes();

      await expect(controller.exportStream({} as any, res)).rejects.toThrow('stream aborted');
      expect(res.write).toHaveBeenCalledWith('first');
      expect(res.end).not.toHaveBeenCalled();
    });
  });
});
