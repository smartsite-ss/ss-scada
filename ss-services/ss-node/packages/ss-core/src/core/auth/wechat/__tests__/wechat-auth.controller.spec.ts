// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('../wechat-auth.service', () => ({ WechatAuthService: class {} }));

import { BadRequestException } from '@nestjs/common';
import { WechatAuthController } from '../wechat-auth.controller';

function makeRes() {
  return {
    cookie: jest.fn(),
    send: jest.fn(),
  } as any;
}

function makeReq(overrides: Record<string, any> = {}) {
  return {
    headers: {},
    socket: { remoteAddress: '10.0.0.1' },
    ...overrides,
  } as any;
}

describe('WechatAuthController', () => {
  let controller: WechatAuthController;
  let mockService: any;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    mockService = {
      generateQrcode: jest.fn().mockResolvedValue({
        state: 'state-1',
        wechatUrl: 'https://wx.example/qr',
        mock: true,
      }),
      getScanStatus: jest.fn(),
      issueTokenForConfirmedScan: jest.fn(),
      handleCallback: jest.fn().mockResolvedValue(undefined),
      handleMockScan: jest.fn().mockResolvedValue(undefined),
    };
    controller = new WechatAuthController(mockService);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('generateQrcode', () => {
    it('extracts the first x-forwarded-for entry as client IP', async () => {
      await controller.generateQrcode(
        makeReq({
          headers: { 'x-forwarded-for': ' 203.0.113.5 , 10.0.0.1', 'user-agent': 'MiniProgram' },
        }),
      );
      expect(mockService.generateQrcode).toHaveBeenCalledWith({
        ip: '203.0.113.5',
        userAgent: 'MiniProgram',
      });
    });

    it('falls back to x-real-ip when x-forwarded-for is absent', async () => {
      await controller.generateQrcode(makeReq({ headers: { 'x-real-ip': '198.51.100.9' } }));
      expect(mockService.generateQrcode).toHaveBeenCalledWith({
        ip: '198.51.100.9',
        userAgent: undefined,
      });
    });

    it('falls back to socket remote address and finally unknown', async () => {
      await controller.generateQrcode(makeReq({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }));
      expect(mockService.generateQrcode).toHaveBeenLastCalledWith({
        ip: '127.0.0.1',
        userAgent: undefined,
      });
      await controller.generateQrcode(makeReq({ headers: {}, socket: undefined }));
      expect(mockService.generateQrcode).toHaveBeenLastCalledWith({
        ip: 'unknown',
        userAgent: undefined,
      });
    });
  });

  describe('getScanStatus', () => {
    it('rejects a missing state parameter', async () => {
      await expect(controller.getScanStatus('', makeRes())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(mockService.getScanStatus).not.toHaveBeenCalled();
    });

    it('returns pending status without issuing cookies', async () => {
      mockService.getScanStatus.mockResolvedValue({ status: 'pending' });
      const res = makeRes();
      await expect(controller.getScanStatus('state-1', res)).resolves.toEqual({
        status: 'pending',
      });
      expect(mockService.issueTokenForConfirmedScan).not.toHaveBeenCalled();
      expect(res.cookie).not.toHaveBeenCalled();
    });

    it('issues auth cookies and returns user when confirmed', async () => {
      mockService.getScanStatus.mockResolvedValue({
        status: 'confirmed',
        user: { id: 'u1', username: 'alice' },
      });
      mockService.issueTokenForConfirmedScan.mockResolvedValue({
        accessToken: 'access-1',
        refreshToken: 'refresh-1',
        user: { id: 'u1', username: 'alice' },
      });
      const res = makeRes();

      const result = await controller.getScanStatus('state-1', res);

      expect(result).toEqual({
        status: 'confirmed',
        user: { id: 'u1', username: 'alice' },
      });
      expect(res.cookie).toHaveBeenCalledWith(
        'accessToken',
        'access-1',
        expect.objectContaining({ httpOnly: true, path: '/', maxAge: 15 * 60 * 1000 }),
      );
      expect(res.cookie).toHaveBeenCalledWith(
        'refreshToken',
        'refresh-1',
        expect.objectContaining({ httpOnly: true, path: '/api/v1/auth' }),
      );
    });

    it('marks state expired when token was already consumed by an earlier poll', async () => {
      mockService.getScanStatus.mockResolvedValue({
        status: 'confirmed',
        user: { id: 'u1', username: 'alice' },
      });
      mockService.issueTokenForConfirmedScan.mockResolvedValue(null);
      const res = makeRes();

      const result = await controller.getScanStatus('state-1', res);

      expect(result.status).toBe('expired');
      expect(res.cookie).not.toHaveBeenCalled();
    });

    it('does not issue tokens when confirmed response lacks a user payload', async () => {
      mockService.getScanStatus.mockResolvedValue({ status: 'confirmed' });
      const res = makeRes();
      await expect(controller.getScanStatus('state-1', res)).resolves.toEqual({
        status: 'confirmed',
      });
      expect(mockService.issueTokenForConfirmedScan).not.toHaveBeenCalled();
    });

    it('uses secure cookies in production when COOKIE_SECURE is unset', async () => {
      delete process.env.COOKIE_SECURE;
      process.env.NODE_ENV = 'production';
      mockService.getScanStatus.mockResolvedValue({
        status: 'confirmed',
        user: { id: 'u1' },
      });
      mockService.issueTokenForConfirmedScan.mockResolvedValue({
        accessToken: 'a',
        refreshToken: 'r',
        user: { id: 'u1' },
      });
      const res = makeRes();
      await controller.getScanStatus('state-1', res);
      expect(res.cookie).toHaveBeenCalledWith(
        'accessToken',
        'a',
        expect.objectContaining({ secure: true }),
      );
    });

    it('honors explicit COOKIE_SECURE=false even in production', async () => {
      process.env.COOKIE_SECURE = 'false';
      process.env.NODE_ENV = 'production';
      mockService.getScanStatus.mockResolvedValue({ status: 'confirmed', user: { id: 'u1' } });
      mockService.issueTokenForConfirmedScan.mockResolvedValue({
        accessToken: 'a',
        refreshToken: 'r',
        user: { id: 'u1' },
      });
      const res = makeRes();
      await controller.getScanStatus('state-1', res);
      expect(res.cookie).toHaveBeenCalledWith(
        'accessToken',
        'a',
        expect.objectContaining({ secure: false }),
      );
    });
  });

  describe('handleCallback', () => {
    it('rejects missing code or state', async () => {
      await expect(controller.handleCallback('', 'state', makeReq(), makeRes())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(controller.handleCallback('code', '', makeReq(), makeRes())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(mockService.handleCallback).not.toHaveBeenCalled();
    });

    it('handles the callback and renders the success page', async () => {
      const res = makeRes();
      await controller.handleCallback('code-1', 'state-123', makeReq(), res);
      expect(mockService.handleCallback).toHaveBeenCalledWith('code-1', 'state-123');
      expect(res.send).toHaveBeenCalledTimes(1);
      const html = res.send.mock.calls[0][0];
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('授权成功');
    });

    it('propagates service errors without sending a response', async () => {
      mockService.handleCallback.mockRejectedValue(new Error('wechat unreachable'));
      const res = makeRes();
      await expect(
        controller.handleCallback('code', 'state', makeReq(), res),
      ).rejects.toThrow('wechat unreachable');
      expect(res.send).not.toHaveBeenCalled();
    });
  });

  describe('mockScan', () => {
    it('routes confirm to handleMockScan and returns the Chinese confirmation message', async () => {
      await expect(controller.mockScan({ state: 's1', action: 'confirm' } as any)).resolves.toEqual({
        message: '已模拟扫码确认',
      });
      expect(mockService.handleMockScan).toHaveBeenCalledWith('s1', 'confirm');
    });

    it('routes cancel to handleMockScan and returns the Chinese cancel message', async () => {
      await expect(controller.mockScan({ state: 's1', action: 'cancel' } as any)).resolves.toEqual({
        message: '已模拟取消扫码',
      });
      expect(mockService.handleMockScan).toHaveBeenCalledWith('s1', 'cancel');
    });

    it('propagates mock scan errors', () => {
      mockService.handleMockScan.mockRejectedValue(new Error('mock disabled'));
      expect(() => controller.mockScan({ state: 's1', action: 'confirm' } as any)).rejects.toThrow(
        'mock disabled',
      );
    });
  });
});
