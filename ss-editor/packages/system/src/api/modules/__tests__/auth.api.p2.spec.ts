// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AxiosInstance } from 'axios';

const mockGet = vi.fn();
const mockPost = vi.fn();

const mockClient = {
  get: mockGet,
  post: mockPost,
} as unknown as AxiosInstance;

vi.mock('../../client', () => ({ default: mockClient }));

async function importAuthApi() {
  const mod = await import('../auth.api');
  return mod.authApi;
}

const ok = (data: any) => ({ data: { code: 200, data, message: 'ok' } });

describe('authApi P2 token refresh, logout and exception branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('login and self-registration', () => {
    it('posts credentials to /auth/login verbatim', async () => {
      const api = await importAuthApi();
      const dto = { username: 'alice', password: 'secret123' };
      mockPost.mockResolvedValueOnce(ok({ user: { id: '1', username: 'alice' } }));

      const result = await api.login(dto);

      expect(mockPost).toHaveBeenCalledWith('/auth/login', dto);
      expect(result.data.user.username).toBe('alice');
    });

    it('posts registration payload with email to /auth/register', async () => {
      const api = await importAuthApi();
      const dto = { username: 'bob', password: 'secret123', email: 'bob@example.com' };
      mockPost.mockResolvedValueOnce(ok({ user: { id: '2', username: 'bob' } }));

      await api.register(dto);

      expect(mockPost).toHaveBeenCalledWith('/auth/register', dto);
    });

    it('propagates invalid-credential and validation rejections', async () => {
      const api = await importAuthApi();
      mockPost.mockRejectedValueOnce(new Error('Invalid username or password'));
      await expect(api.login({ username: 'a', password: 'b' })).rejects.toThrow('Invalid username or password');

      mockPost.mockRejectedValueOnce(new Error('Username must be at least 3 characters'));
      await expect(api.register({ username: 'a', password: '123456', email: 'a@b.com' }))
        .rejects.toThrow('Username must be at least 3 characters');
    });
  });

  describe('token refresh and logout', () => {
    it('posts an empty body for Cookie-mode refreshToken', async () => {
      const api = await importAuthApi();
      mockPost.mockResolvedValueOnce(ok({ message: 'refreshed' }));

      const result = await api.refreshToken();

      expect(mockPost).toHaveBeenCalledWith('/auth/refresh', {});
      expect(result.data.message).toBe('refreshed');
    });

    it('posts an empty body for logout in Cookie mode', async () => {
      const api = await importAuthApi();
      mockPost.mockResolvedValueOnce({ data: ok(null) });

      await api.logout();

      expect(mockPost).toHaveBeenCalledWith('/auth/logout', {});
    });

    it('sends refreshToken in the body for Bearer-mode logout', async () => {
      const api = await importAuthApi();
      mockPost.mockResolvedValueOnce({ data: ok(null) });

      await api.logout('rt-123');

      expect(mockPost).toHaveBeenCalledWith('/auth/logout', { refreshToken: 'rt-123' });
    });

    it('propagates refresh and logout failures', async () => {
      const api = await importAuthApi();
      mockPost.mockRejectedValueOnce(new Error('Refresh token expired'));
      await expect(api.refreshToken()).rejects.toThrow('Refresh token expired');

      mockPost.mockRejectedValueOnce(new Error('Logout failed'));
      await expect(api.logout()).rejects.toThrow('Logout failed');
    });
  });

  describe('WeChat QR code status and feature switches', () => {
    it('unwraps qrcode data or falls back to raw body', async () => {
      const api = await importAuthApi();
      const qr = { state: 's1', wechatUrl: 'mock://confirm', mock: true, expiresAt: 12345 };
      mockPost.mockResolvedValueOnce(ok(qr));
      expect(await api.generateWechatQrcode()).toEqual(qr);
      expect(mockPost).toHaveBeenCalledWith('/auth/wechat/qrcode', {});

      mockPost.mockResolvedValueOnce({ data: qr });
      expect(await api.generateWechatQrcode()).toEqual(qr);
    });

    it('unwraps pending/scanned/confirmed/expired/cancelled status responses', async () => {
      const api = await importAuthApi();
      for (const status of ['pending', 'scanned', 'confirmed', 'expired', 'cancelled'] as const) {
        mockGet.mockResolvedValueOnce(ok({ status, remainingSeconds: 0 }));
        const result = await api.getWechatScanStatus('state-x');
        expect(result.status).toBe(status);
        expect(mockGet).toHaveBeenCalledWith('/auth/wechat/status', { params: { state: 'state-x' } });
      }
    });

    it('posts mock-scan confirm/cancel actions', async () => {
      const api = await importAuthApi();
      mockPost.mockResolvedValue(ok({ message: 'ok' }));

      await api.wechatMockScan('state-x', 'confirm');
      await api.wechatMockScan('state-x', 'cancel');

      expect(mockPost.mock.calls[0]).toEqual(['/auth/wechat/mock-scan', { state: 'state-x', action: 'confirm' }]);
      expect(mockPost.mock.calls[1]).toEqual(['/auth/wechat/mock-scan', { state: 'state-x', action: 'cancel' }]);
    });

    it('returns login feature switches with both wrapped and bare responses', async () => {
      const api = await importAuthApi();
      const features = { wechatLoginEnabled: true, smsLoginEnabled: false };
      mockGet.mockResolvedValueOnce(ok(features));
      expect(await api.getLoginFeatures()).toEqual(features);

      mockGet.mockResolvedValueOnce({ data: features });
      expect(await api.getLoginFeatures()).toEqual(features);
    });

    it('propagates qrcode and status polling failures', async () => {
      const api = await importAuthApi();
      mockPost.mockRejectedValueOnce(new Error('WeChat disabled'));
      await expect(api.generateWechatQrcode()).rejects.toThrow('WeChat disabled');

      mockGet.mockRejectedValueOnce(new Error('State expired'));
      await expect(api.getWechatScanStatus('old-state')).rejects.toThrow('State expired');
    });
  });
});
