// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { RequestIdMiddleware } from '../middleware/request-id.middleware';
import { GlobalExceptionFilter } from '../filters/global-exception.filter';
import { BusinessException, SystemError } from '@ss-node/ss-sdk';

function createMiddlewarePair(headers: Record<string, string> = {}) {
  const req = { headers, method: 'GET', url: '/api/v1/projects' } as unknown as Request;
  const res = {
    setHeader: jest.fn(),
  } as unknown as Response;
  return { req, res };
}

function createFilterHost(
  requestOverrides: Partial<Request> = {},
): { host: ArgumentsHost; response: any; request: any } {
  const response = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  const request = {
    url: '/api/v1/projects',
    method: 'GET',
    ip: '127.0.0.1',
    headers: {},
    ...requestOverrides,
  };
  const host = {
    switchToHttp: jest.fn().mockReturnValue({
      getRequest: jest.fn().mockReturnValue(request),
      getResponse: jest.fn().mockReturnValue(response),
    }),
  } as unknown as ArgumentsHost;
  return { host, response, request };
}

describe('RequestIdMiddleware (boundary and exception branches)', () => {
  const middleware = new RequestIdMiddleware();

  it('should preserve a client-supplied X-Request-Id and echo it on the response', () => {
    const { req, res } = createMiddlewarePair({ 'x-request-id': 'client-trace-001' });
    const next = jest.fn();

    middleware.use(req, res, next);

    expect(req.headers['x-request-id']).toBe('client-trace-001');
    expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', 'client-trace-001');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('should generate a UUID when X-Request-Id is absent', () => {
    const { req, res } = createMiddlewarePair();
    const next = jest.fn();

    middleware.use(req, res, next);

    const generated = req.headers['x-request-id'] as string;
    expect(generated).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', generated);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('should treat an empty X-Request-Id as missing and issue a fresh UUID', () => {
    const { req, res } = createMiddlewarePair({ 'x-request-id': '' });
    middleware.use(req, res, jest.fn());

    expect(req.headers['x-request-id']).not.toBe('');
    expect(req.headers['x-request-id']).toBeDefined();
    expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', req.headers['x-request-id']);
  });

  it('should generate distinct IDs for sequential requests', () => {
    const first = createMiddlewarePair();
    const second = createMiddlewarePair();
    middleware.use(first.req, first.res, jest.fn());
    middleware.use(second.req, second.res, jest.fn());

    expect(first.req.headers['x-request-id']).not.toBe(second.req.headers['x-request-id']);
  });
});

describe('GlobalExceptionFilter (branch and boundary coverage)', () => {
  let filter: GlobalExceptionFilter;

  beforeEach(() => {
    filter = new GlobalExceptionFilter();
    jest.spyOn((filter as any).logger, 'error').mockImplementation();
    jest.spyOn((filter as any).logger, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    [HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED'],
    [HttpStatus.FORBIDDEN, 'FORBIDDEN'],
    [HttpStatus.NOT_FOUND, 'NOT_FOUND'],
    [HttpStatus.CONFLICT, 'CONFLICT'],
    [HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_ERROR'],
    [HttpStatus.BAD_REQUEST, 'HTTP_ERROR'],
    [HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL_ERROR'],
  ])('should map HTTP status %i to business code %s', (status, expectedCode) => {
    const { host, response } = createFilterHost();
    filter.catch(new HttpException('failure', status), host);

    expect(response.status).toHaveBeenCalledWith(status);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: status, code: expectedCode, path: '/api/v1/projects' }),
    );
  });

  it('should prefer a custom business code from the exception response object', () => {
    const { host, response } = createFilterHost();
    filter.catch(
      new BadRequestException({ code: 'WECHAT_CODE_INVALID', message: 'invalid code' }),
      host,
    );

    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'WECHAT_CODE_INVALID', message: 'invalid code' }),
    );
  });

  it('should normalize string validation messages into field/message detail objects', () => {
    const { host, response } = createFilterHost();
    filter.catch(
      new BadRequestException(['name should not be empty', 'projectId must be a UUID']),
      host,
    );

    const body = response.json.mock.calls[0][0];
    expect(body.details).toEqual([
      { field: 'name', message: 'should not be empty' },
      { field: 'projectId', message: 'must be a UUID' },
    ]);
    expect(body.message).toBe('请求参数校验失败');
  });

  it('should safely serialize nested object validation constraints without crashing', () => {
    const { host, response } = createFilterHost();
    filter.catch(
      new BadRequestException([
        { property: 'name', constraints: { isNotEmpty: 'name is required' } },
        42,
      ]),
      host,
    );

    const body = response.json.mock.calls[0][0];
    expect(body.details).toEqual([
      { message: '{"property":"name","constraints":{"isNotEmpty":"name is required"}}' },
      { message: '42' },
    ]);
  });

  it('should include requestId when the request carries one', () => {
    const { host, response } = createFilterHost({ headers: { 'x-request-id': 'trace-42' } });
    filter.catch(new NotFoundException('missing'), host);

    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: 'trace-42', path: '/api/v1/projects' }),
    );
  });

  it('should omit requestId and optional metadata for plain HttpException', () => {
    const { host, response } = createFilterHost();
    filter.catch(new UnauthorizedException(), host);

    const body = response.json.mock.calls[0][0];
    expect(body.requestId).toBeUndefined();
    expect(body.category).toBeUndefined();
    expect(body.severity).toBeUndefined();
    expect(body.details).toBeUndefined();
    expect(body.timestamp).toEqual(expect.any(String));
  });

  it('should map ScadaError category and severity to HTTP status and metadata', () => {
    const { host, response } = createFilterHost();
    filter.catch(
      new BusinessException('DEVICE_OFFLINE', 'device is offline', {
        category: 'device',
        severity: 'error',
      }),
      host,
    );

    const body = response.json.mock.calls[0][0];
    expect(body.code).toBe('DEVICE_OFFLINE');
    expect(body.category).toBe('device');
    expect(body.severity).toBe('error');
    expect(body.statusCode).toBe(HttpStatus.SERVICE_UNAVAILABLE);
  });

  it('should force HTTP 500 for fatal ScadaError regardless of category', () => {
    const { host, response } = createFilterHost();
    filter.catch(new SystemError('fatal failure'), host);

    expect(response.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'SYS_001', category: 'system', severity: 'fatal' }),
    );
  });

  it('should map warn-severity ScadaError to HTTP 200', () => {
    const { host, response } = createFilterHost();
    filter.catch(
      new BusinessException('WARN_001', 'degraded', { category: 'data', severity: 'warn' }),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(HttpStatus.OK);
  });

  it('should convert a plain Error into a 500 INTERNAL_ERROR response', () => {
    const { host, response } = createFilterHost();
    filter.catch(new TypeError('cannot read property x'), host);

    expect(response.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'INTERNAL_ERROR',
        error: 'TypeError',
        message: 'cannot read property x',
      }),
    );
  });

  it('should convert a non-Error thrown value into a 500 response without crashing', () => {
    const { host, response } = createFilterHost();
    filter.catch('string-throw', host);

    expect(response.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'INTERNAL_ERROR', message: '服务器内部错误' }),
    );
  });
});
