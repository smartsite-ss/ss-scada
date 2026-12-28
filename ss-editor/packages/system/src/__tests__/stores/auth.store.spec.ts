// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useAuthStore } from '../../stores/auth.store';

/**
 * S-C03: HttpOnly Cookie authentication mode tests
 *
 * Tokens are managed by the backend via HttpOnly Cookie; the frontend only maintains an auth state flag:
 * - store.token === 'httpOnly' means authenticated (Cookie mode)
 * - store.token === 'debug-mock-token' means debug mode
 * - store.token === null means unauthenticated
 *
 * The sessionRestored flag prevents repeated calls to restoreSession.
 */

vi.mock('../../api/modules/auth.api', () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    refreshToken: vi.fn(),
    logout: vi.fn(),
  },
}));

vi.mock('../../api/modules/user.api', () => ({
  userApi: {
    getProfile: vi.fn(),
  },
}));

vi.mock('../../api/modules/role.api', () => ({
  roleApi: {
    getRole: vi.fn(),
  },
}));

describe('useAuthStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    // Clear mock call counts and the once queue to avoid cross-test accumulation
    // (loadPermissions internally also calls userApi.getProfile, affecting count assertions)
    vi.clearAllMocks();
  });

  describe('initial state', () => {
    it('should have null user initially', () => {
      const store = useAuthStore();
      expect(store.user).toBeNull();
    });

    it('should have null token initially', () => {
      const store = useAuthStore();
      expect(store.token).toBeNull();
    });

    it('should not be authenticated initially', () => {
      const store = useAuthStore();
      expect(store.isAuthenticated).toBe(false);
    });

    it('should have loading as false initially', () => {
      const store = useAuthStore();
      expect(store.loading).toBe(false);
    });

    it('should have sessionRestored as false initially', () => {
      const store = useAuthStore();
      expect(store.sessionRestored).toBe(false);
    });
  });

  describe('initDebugSession', () => {
    it('should set debug user and token', () => {
      const store = useAuthStore();
      store.initDebugSession();

      expect(store.isAuthenticated).toBe(true);
      expect(store.user?.username).toBe('debug');
      expect(store.user?.role).toBe('admin');
      expect(store.token).toBe('debug-mock-token');
    });

    it('should mark sessionRestored true after initDebugSession', () => {
      const store = useAuthStore();
      store.initDebugSession();
      expect(store.sessionRestored).toBe(true);
    });
  });

  describe('logout', () => {
    it('should clear user, token, and refresh token', async () => {
      const store = useAuthStore();
      store.initDebugSession();
      expect(store.isAuthenticated).toBe(true);

      await store.logout();

      expect(store.user).toBeNull();
      expect(store.token).toBeNull();
      expect(store.refreshToken).toBeNull();
      expect(store.isAuthenticated).toBe(false);
    });

    it('should reset sessionRestored after logout', async () => {
      const store = useAuthStore();
      store.initDebugSession();
      expect(store.sessionRestored).toBe(true);

      await store.logout();
      expect(store.sessionRestored).toBe(false);
    });
  });

  describe('login', () => {
    it('should set loading to true during login', async () => {
      const { authApi } = await import('../../api/modules/auth.api');
      (authApi.login as any).mockResolvedValueOnce({
        data: { user: { id: '1', username: 'test', role: 'user' } },
      });

      const store = useAuthStore();
      const promise = store.login({ username: 'test', password: 'test' });
      expect(store.loading).toBe(true);
      await promise;
      expect(store.loading).toBe(false);
    });

    it('should set user and httpOnly flag on successful login', async () => {
      const { authApi } = await import('../../api/modules/auth.api');
      (authApi.login as any).mockResolvedValueOnce({
        data: { user: { id: '1', username: 'testuser', role: 'admin' } },
      });

      const store = useAuthStore();
      const result = await store.login({ username: 'testuser', password: 'password123' });

      expect(result).toBe(true);
      expect(store.isAuthenticated).toBe(true);
      expect(store.user?.username).toBe('testuser');
      // S-C03: token flagged as 'httpOnly' (the real token is in the Cookie, unreadable from JS)
      expect(store.token).toBe('httpOnly');
      expect(store.refreshToken).toBe('httpOnly');
    });

    it('should mark sessionRestored true after successful login', async () => {
      const { authApi } = await import('../../api/modules/auth.api');
      (authApi.login as any).mockResolvedValueOnce({
        data: { user: { id: '1', username: 'testuser', role: 'admin' } },
      });

      const store = useAuthStore();
      await store.login({ username: 'testuser', password: 'password123' });

      expect(store.sessionRestored).toBe(true);
    });
  });

  describe('register', () => {
    it('should set user and httpOnly flag on successful registration', async () => {
      const { authApi } = await import('../../api/modules/auth.api');
      (authApi.register as any).mockResolvedValueOnce({
        data: { user: { id: '3', username: 'newuser', role: 'user' } },
      });

      const store = useAuthStore();
      const result = await store.register({ username: 'newuser', password: 'newpw', email: 'new@test.com' });

      expect(result).toBe(true);
      expect(store.isAuthenticated).toBe(true);
      expect(store.user?.username).toBe('newuser');
      expect(store.token).toBe('httpOnly');
    });
  });

  describe('restoreSession', () => {
    it('should return true and set httpOnly flag when profile loads successfully', async () => {
      const { userApi } = await import('../../api/modules/user.api');
      (userApi.getProfile as any).mockResolvedValueOnce({
        data: { id: '4', username: 'existing', email: 'existing@test.com', role: 'viewer' },
      });

      const store = useAuthStore();
      const result = await store.restoreSession();

      expect(result).toBe(true);
      expect(store.isAuthenticated).toBe(true);
      expect(store.user?.username).toBe('existing');
      expect(store.user?.role).toBe('viewer');
      expect(store.token).toBe('httpOnly');
      expect(store.sessionRestored).toBe(true);
    });

    it('should clear tokens and return false when restore fails', async () => {
      const { userApi } = await import('../../api/modules/user.api');
      (userApi.getProfile as any).mockRejectedValueOnce(new Error('Token expired'));

      const store = useAuthStore();
      const result = await store.restoreSession();

      expect(result).toBe(false);
      expect(store.token).toBeNull();
      expect(store.isAuthenticated).toBe(false);
      expect(store.sessionRestored).toBe(true);
    });

    it('should not call getProfile again after sessionRestored is true', async () => {
      const { userApi } = await import('../../api/modules/user.api');
      (userApi.getProfile as any).mockResolvedValueOnce({
        data: { id: '4', username: 'existing', role: 'viewer' },
      });

      const store = useAuthStore();
      await store.restoreSession();
      // Second call: sessionRestored is already true, should return directly without issuing a request
      const result = await store.restoreSession();
      expect(result).toBe(true);
      expect(userApi.getProfile).toHaveBeenCalledTimes(1);
    });

    it('should share in-flight Promise across concurrent calls', async () => {
      const { userApi } = await import('../../api/modules/user.api');
      (userApi.getProfile as any).mockResolvedValueOnce({
        data: { id: '4', username: 'existing', role: 'viewer' },
      });

      const store = useAuthStore();
      // Call restoreSession twice concurrently
      const [r1, r2] = await Promise.all([store.restoreSession(), store.restoreSession()]);
      expect(r1).toBe(true);
      expect(r2).toBe(true);
      // Only one backend request should be issued
      expect(userApi.getProfile).toHaveBeenCalledTimes(1);
    });
  });

  describe('menuIds & isAdmin', () => {
    it('Initially menuIds should be an empty array', () => {
      const store = useAuthStore();
      expect(store.menuIds).toEqual([]);
    });

    it('Initially isAdmin should be false (user is null)', () => {
      const store = useAuthStore();
      expect(store.isAdmin).toBe(false);
    });

    it('After initDebugSession, isAdmin should be true (DEBUG_USER.role=admin) and menuIds empty', () => {
      const store = useAuthStore();
      store.initDebugSession();
      expect(store.isAdmin).toBe(true);
      expect(store.menuIds).toEqual([]);
    });

    it('After login, menuIds should be loaded from profile.roleEntity.menuIds', async () => {
      const { authApi } = await import('../../api/modules/auth.api');
      const { userApi } = await import('../../api/modules/user.api');
      (authApi.login as any).mockResolvedValueOnce({
        data: { user: { id: '1', username: 'u', role: 'user' } },
      });
      // loadPermissions internally calls getProfile, returning the full profile with roleEntity
      (userApi.getProfile as any).mockResolvedValueOnce({
        data: {
          id: '1', username: 'u', role: 'user',
          roleEntity: { id: 'r1', code: 'user', permissions: ['device:view'], menuIds: ['device', 'alarm'] },
        },
      });

      const store = useAuthStore();
      await store.login({ username: 'u', password: 'p' });

      expect(store.menuIds).toEqual(['device', 'alarm']);
      expect(store.isAdmin).toBe(false);
    });

    it('After login, isAdmin should be true for an admin user (based on roleEntity.code)', async () => {
      const { authApi } = await import('../../api/modules/auth.api');
      const { userApi } = await import('../../api/modules/user.api');
      (authApi.login as any).mockResolvedValueOnce({
        data: { user: { id: '1', username: 'a', role: 'admin' } },
      });
      (userApi.getProfile as any).mockResolvedValueOnce({
        data: {
          id: '1', username: 'a', role: 'admin',
          roleEntity: { id: 'r0', code: 'admin', permissions: ['*:*'], menuIds: [] },
        },
      });

      const store = useAuthStore();
      await store.login({ username: 'a', password: 'p' });

      expect(store.isAdmin).toBe(true);
      expect(store.menuIds).toEqual([]);
    });

    it('After logout, menuIds should be cleared', async () => {
      const store = useAuthStore();
      store.initDebugSession();
      expect(store.menuIds).toEqual([]);

      await store.logout();
      expect(store.menuIds).toEqual([]);
      expect(store.isAdmin).toBe(false);
    });

    it('After restoreSession fails, menuIds should be cleared', async () => {
      const { userApi } = await import('../../api/modules/user.api');
      (userApi.getProfile as any).mockRejectedValueOnce(new Error('expired'));

      const store = useAuthStore();
      await store.restoreSession();

      expect(store.menuIds).toEqual([]);
      expect(store.isAdmin).toBe(false);
    });
  });

  describe('P2 login, registration and token lifecycle branches', () => {
    it('propagates login rejection and resets loading without marking session restored', async () => {
      const { authApi } = await import('../../api/modules/auth.api');
      (authApi.login as any).mockRejectedValueOnce(new Error('Invalid credentials'));

      const store = useAuthStore();
      await expect(store.login({ username: 'u', password: 'wrong' })).rejects.toThrow('Invalid credentials');
      expect(store.loading).toBe(false);
      expect(store.isAuthenticated).toBe(false);
      expect(store.sessionRestored).toBe(false);
    });

    it('propagates registration rejection and resets loading', async () => {
      const { authApi } = await import('../../api/modules/auth.api');
      (authApi.register as any).mockRejectedValueOnce(new Error('Email already registered'));

      const store = useAuthStore();
      await expect(store.register({ username: 'u', password: '123456', email: 'dup@test.com' }))
        .rejects.toThrow('Email already registered');
      expect(store.loading).toBe(false);
      expect(store.user).toBeNull();
    });

    it('stores Bearer-mode accessToken and refreshToken when the login body provides them', async () => {
      const { authApi } = await import('../../api/modules/auth.api');
      const { userApi } = await import('../../api/modules/user.api');
      (authApi.login as any).mockResolvedValueOnce({
        data: { accessToken: 'at-1', refreshToken: 'rt-1', user: { id: '1', username: 'desktop', role: 'user' } },
      });
      (userApi.getProfile as any).mockResolvedValueOnce({
        data: { id: '1', username: 'desktop', role: 'user', roleEntity: { code: 'user', permissions: ['device:view'], menuIds: ['device'] } },
      });

      const store = useAuthStore();
      const result = await store.login({ username: 'desktop', password: 'pw' });

      expect(result).toBe(true);
      expect(store.token).toBe('at-1');
      expect(store.refreshToken).toBe('rt-1');
      expect(store.permissions).toEqual(['device:view']);
    });

    it('passes the Bearer refreshToken to authApi.logout and still clears state when logout fails', async () => {
      const { authApi } = await import('../../api/modules/auth.api');
      (authApi.login as any).mockResolvedValueOnce({
        data: { accessToken: 'at-2', refreshToken: 'rt-2', user: { id: '2', username: 'u2', role: 'admin' } },
      });
      (authApi.logout as any).mockRejectedValueOnce(new Error('Network error'));

      const store = useAuthStore();
      await store.login({ username: 'u2', password: 'pw' });
      await store.logout();

      expect(authApi.logout).toHaveBeenCalledWith('rt-2');
      expect(store.user).toBeNull();
      expect(store.token).toBeNull();
      expect(store.refreshToken).toBeNull();
      expect(store.permissions).toEqual([]);
      expect(store.sessionRestored).toBe(false);
    });

    it('passes undefined to logout in Cookie mode', async () => {
      const { authApi } = await import('../../api/modules/auth.api');
      (authApi.logout as any).mockResolvedValueOnce(undefined);

      const store = useAuthStore();
      store.initDebugSession();
      await store.logout();

      expect(authApi.logout).toHaveBeenCalledWith(undefined);
    });

    it('establishes an httpOnly session via loginWithWechat and loads permissions', async () => {
      const { userApi } = await import('../../api/modules/user.api');
      (userApi.getProfile as any).mockResolvedValueOnce({
        data: {
          id: '3', username: 'wechat', role: 'viewer',
          roleEntity: { code: 'viewer', permissions: ['device:view'], menuIds: ['device'] },
        },
      });

      const store = useAuthStore();
      const result = await store.loginWithWechat({
        id: '3', username: 'wechat', displayName: 'WeChat User', role: 'viewer',
      });

      expect(result).toBe(true);
      expect(store.token).toBe('httpOnly');
      expect(store.user?.username).toBe('wechat');
      expect(store.menuIds).toEqual(['device']);
      expect(store.sessionRestored).toBe(true);
    });

    it('grants *:* to an admin profile whose roleEntity permissions are null', async () => {
      const { userApi } = await import('../../api/modules/user.api');
      (userApi.getProfile as any).mockResolvedValueOnce({
        data: {
          id: '4', username: 'admin2', role: 'admin',
          roleEntity: { code: 'admin', permissions: null, menuIds: null },
        },
      });

      const store = useAuthStore();
      await store.restoreSession();

      expect(store.permissions).toEqual(['*:*']);
      expect(store.menuIds).toEqual([]);
      expect(store.isAdmin).toBe(true);
    });

    it('falls back to roleApi.getRole when profile only contains roleId', async () => {
      const { userApi } = await import('../../api/modules/user.api');
      const { roleApi } = await import('../../api/modules/role.api');
      (userApi.getProfile as any).mockResolvedValueOnce({
        data: { id: '5', username: 'legacy', role: 'operator', roleId: 'r-9' },
      });
      (roleApi.getRole as any).mockResolvedValueOnce({
        data: { id: 'r-9', code: 'operator', permissions: ['alarm:view'], menuIds: ['alarms'] },
      });

      const store = useAuthStore();
      await store.restoreSession();

      expect(roleApi.getRole).toHaveBeenCalledWith('r-9');
      expect(store.permissions).toEqual(['alarm:view']);
      expect(store.menuIds).toEqual(['alarms']);
    });

    it('clears permissions when profile lacks role data for a non-admin user', async () => {
      const { userApi } = await import('../../api/modules/user.api');
      (userApi.getProfile as any).mockResolvedValueOnce({
        data: { id: '6', username: 'guest', role: 'guest' },
      });

      const store = useAuthStore();
      await store.restoreSession();

      expect(store.permissions).toEqual([]);
      expect(store.menuIds).toEqual([]);
      expect(store.isAdmin).toBe(false);
    });
  });
});
