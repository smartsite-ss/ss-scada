// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

jest.mock('../wechat-mp-auth.service', () => ({ WechatMpAuthService: class {} }));

import { WechatMpAuthController } from '../wechat-mp-auth.controller';

function makeReq(overrides: Record<string, any> = {}) {
  return {
    headers: {},
    socket: { remoteAddress: '10.0.0.2' },
    ...overrides,
  } as any;
}

describe('WechatMpAuthController', () => {
  let controller: WechatMpAuthController;
  let mockService: any;

  beforeEach(() => {
    mockService = {
      login: jest.fn(),
      bind: jest.fn(),
      loginWithPassword: jest.fn(),
      unbind: jest.fn(),
    };
    controller = new WechatMpAuthController(mockService);
  });

  describe('login', () => {
    it('forwards loginCode plus client metadata to the service', async () => {
      mockService.login.mockResolvedValue({ bindingRequired: false, tokenPair: { accessToken: 'a' } });
      const result = await controller.login(
        { loginCode: 'wx-code' } as any,
        makeReq({
          headers: { 'x-forwarded-for': '203.0.113.8, 10.0.0.2', 'user-agent': 'MicroMessenger' },
        }),
      );
      expect(result).toEqual({ bindingRequired: false, tokenPair: { accessToken: 'a' } });
      expect(mockService.login).toHaveBeenCalledWith('wx-code', {
        ip: '203.0.113.8',
        userAgent: 'MicroMessenger',
      });
    });

    it('handles bindingRequired responses with null token pair', async () => {
      mockService.login.mockResolvedValue({ bindingRequired: true, tokenPair: null });
      await expect(
        controller.login({ loginCode: 'wx-code' } as any, makeReq()),
      ).resolves.toEqual({ bindingRequired: true, tokenPair: null });
    });

    it('uses x-real-ip then socket address for the client IP', async () => {
      mockService.login.mockResolvedValue({});
      await controller.login(
        { loginCode: 'c1' } as any,
        makeReq({ headers: { 'x-real-ip': '192.0.2.7' } }),
      );
      expect(mockService.login).toHaveBeenLastCalledWith('c1', {
        ip: '192.0.2.7',
        userAgent: undefined,
      });

      await controller.login(
        { loginCode: 'c2' } as any,
        makeReq({ headers: {}, socket: { remoteAddress: '172.16.0.3' } }),
      );
      expect(mockService.login).toHaveBeenLastCalledWith('c2', {
        ip: '172.16.0.3',
        userAgent: undefined,
      });
    });

    it('propagates login failures', async () => {
      mockService.login.mockRejectedValue(new Error('code2session failed'));
      await expect(
        controller.login({ loginCode: 'bad' } as any, makeReq()),
      ).rejects.toThrow('code2session failed');
    });
  });

  describe('bind', () => {
    it('forwards credentials and client metadata to the service', async () => {
      mockService.bind.mockResolvedValue({ tokenPair: { accessToken: 'a' } });
      const dto = { loginCode: 'code', username: 'alice', password: 'secret' } as any;
      await controller.bind(dto, makeReq({ headers: { 'user-agent': 'MP' } }));
      expect(mockService.bind).toHaveBeenCalledWith('code', 'alice', 'secret', {
        ip: '10.0.0.2',
        userAgent: 'MP',
      });
    });

    it('propagates binding errors', async () => {
      mockService.bind.mockRejectedValue(new Error('account already bound'));
      await expect(
        controller.bind(
          { loginCode: 'c', username: 'u', password: 'p' } as any,
          makeReq(),
        ),
      ).rejects.toThrow('account already bound');
    });
  });

  describe('loginWithPassword', () => {
    it('forwards username/password and returns the service payload', async () => {
      const payload = {
        tokenPair: { accessToken: 'a', refreshToken: 'r' },
        userInformation: { userId: 'u1', username: 'alice' },
      };
      mockService.loginWithPassword.mockResolvedValue(payload);
      const result = await controller.loginWithPassword(
        { username: 'alice', password: 'secret' } as any,
        makeReq({ headers: { 'x-real-ip': '198.51.100.3' } }),
      );
      expect(result).toBe(payload);
      expect(mockService.loginWithPassword).toHaveBeenCalledWith('alice', 'secret', {
        ip: '198.51.100.3',
        userAgent: undefined,
      });
    });

    it('propagates invalid credential errors', async () => {
      mockService.loginWithPassword.mockRejectedValue(new Error('invalid credentials'));
      await expect(
        controller.loginWithPassword({ username: 'a', password: 'b' } as any, makeReq()),
      ).rejects.toThrow('invalid credentials');
    });
  });

  describe('unbind', () => {
    it('uses the authenticated user id from the request', async () => {
      mockService.unbind.mockResolvedValue({ message: 'unbound' });
      const req = makeReq({
        user: { id: 'user-99', username: 'alice', role: 'user' },
        headers: { 'user-agent': 'MP', 'x-forwarded-for': '203.0.113.1' },
      });
      await expect(controller.unbind(req)).resolves.toEqual({ message: 'unbound' });
      expect(mockService.unbind).toHaveBeenCalledWith('user-99', {
        ip: '203.0.113.1',
        userAgent: 'MP',
      });
    });

    it('propagates unbind errors', async () => {
      mockService.unbind.mockRejectedValue(new Error('not bound'));
      await expect(
        controller.unbind(makeReq({ user: { id: 'u1' } })),
      ).rejects.toThrow('not bound');
    });
  });
});
