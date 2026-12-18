// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

// ======================== Mock i18n / locale helpers ========================
const t = vi.fn((key: string) => key);
vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
  getLocale: () => 'zh-CN',
  setLocale: vi.fn(),
  LOCALE_OPTIONS: [{ code: 'zh-CN', label: 'Chinese' }],
  SUPPORTED_LOCALE_CODES: ['zh-CN', 'en-US'],
  LANGUAGE_STORAGE_KEY: 'scada-locale',
}));

// ======================== Mock vue-router ========================
const mockRouterPush = vi.fn();
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockRouterPush }),
}));

// ======================== Mock auth store ========================
const mockAuthStore = {
  login: vi.fn(),
  register: vi.fn(),
  loginWithWechat: vi.fn(),
};
vi.mock('../stores/auth.store', () => ({
  useAuthStore: () => mockAuthStore,
}));

// ======================== Mock auth API (component level) ========================
const WECHAT_STATE = 'wechat-state-001';
const CONFIRMED_USER = {
  id: 'user-1',
  username: 'scanuser',
  displayName: 'Scan User',
  role: 'user',
};
const mockAuthApi = {
  getLoginFeatures: vi.fn(),
  generateWechatQrcode: vi.fn(),
  getWechatScanStatus: vi.fn(),
  wechatMockScan: vi.fn(),
};
vi.mock('../api/modules/auth.api', () => ({
  authApi: mockAuthApi,
}));

// 3 API methods under test use the shared HTTP client; keep it spied for URL assertions.
const mockClient = {
  post: vi.fn(),
  get: vi.fn(),
};
vi.mock('../api/client', () => ({
  default: mockClient,
}));

// ======================== Helpers ========================
async function mountLoginView() {
  const mod = await import('../views/LoginView.vue');
  return mount(mod.default, {
    global: { mocks: { $t: t } },
  });
}

function qrcodeFixture(overrides: Record<string, any> = {}) {
  return {
    state: WECHAT_STATE,
    wechatUrl: 'mock://wechat-qr',
    mock: true,
    expiresAt: Date.now() + 120000,
    ...overrides,
  };
}

function scanStatusFixture(status: string, overrides: Record<string, any> = {}) {
  return { status, remainingSeconds: 100, ...overrides };
}

describe('LoginView - WeChat QR login', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    localStorage.clear();

    mockAuthApi.getLoginFeatures.mockResolvedValue({ wechatLoginEnabled: true, smsLoginEnabled: false });
    mockAuthApi.generateWechatQrcode.mockResolvedValue(qrcodeFixture());
    mockAuthApi.getWechatScanStatus.mockResolvedValue(scanStatusFixture('pending'));
    mockAuthApi.wechatMockScan.mockResolvedValue({ message: 'ok' });
    mockAuthStore.loginWithWechat.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('TC-LOGIN-WX-001: switching to WeChat mode calls generateWechatQrcode', async () => {
    const wrapper = await mountLoginView();
    await flushPromises();

    const modeTabs = wrapper.findAll('.mode-tab');
    expect(modeTabs.length, 'password and WeChat mode tabs should be rendered').toBe(2);
    await modeTabs[1].trigger('click');
    await flushPromises();

    expect(mockAuthApi.generateWechatQrcode, 'WeChat mode should request a QR code').toHaveBeenCalledTimes(1);
    expect((wrapper.vm as any).loginMode, 'login mode should be wechat').toBe('wechat');
    expect((wrapper.vm as any).wechatState, 'QR state should be stored').toBe(WECHAT_STATE);
  });

  it('TC-LOGIN-WX-002: polling queries scan status on a 1500ms interval', async () => {
    vi.useFakeTimers();
    const wrapper = await mountLoginView();
    await flushPromises();

    await (wrapper.vm as any).switchLoginMode('wechat');
    await flushPromises();
    expect(mockAuthApi.getWechatScanStatus, 'no poll before the first interval').not.toHaveBeenCalled();

    vi.advanceTimersByTime(1500);
    await flushPromises();
    expect(mockAuthApi.getWechatScanStatus, 'poll should query the generated state').toHaveBeenCalledWith(WECHAT_STATE);
    expect(mockAuthApi.getWechatScanStatus, 'exactly one poll after one interval').toHaveBeenCalledTimes(1);
  });

  it('TC-LOGIN-WX-003: confirmed status logs in and navigates to /system', async () => {
    vi.useFakeTimers();
    mockAuthApi.getWechatScanStatus.mockResolvedValue(
      scanStatusFixture('confirmed', { user: CONFIRMED_USER }),
    );
    const wrapper = await mountLoginView();
    await flushPromises();

    await (wrapper.vm as any).switchLoginMode('wechat');
    await flushPromises();
    vi.advanceTimersByTime(1500);
    await flushPromises();

    expect(mockAuthStore.loginWithWechat, 'confirmed user should be logged in').toHaveBeenCalledWith(CONFIRMED_USER);
    expect(mockRouterPush, 'successful scan login should navigate home').toHaveBeenCalledWith('/system');

    // Terminal state stops the timer: further ticks must not poll again.
    mockAuthApi.getWechatScanStatus.mockClear();
    vi.advanceTimersByTime(3000);
    await flushPromises();
    expect(mockAuthApi.getWechatScanStatus, 'polling stops after confirmed').not.toHaveBeenCalled();
  });

  it('TC-LOGIN-WX-004: switching back to password mode stops polling', async () => {
    vi.useFakeTimers();
    const wrapper = await mountLoginView();
    await flushPromises();

    await (wrapper.vm as any).switchLoginMode('wechat');
    await flushPromises();
    await (wrapper.vm as any).switchLoginMode('password');
    await flushPromises();

    mockAuthApi.getWechatScanStatus.mockClear();
    vi.advanceTimersByTime(3000);
    await flushPromises();
    expect(mockAuthApi.getWechatScanStatus, 'leaving WeChat mode cancels polling').not.toHaveBeenCalled();
  });

  it('TC-LOGIN-WX-005: unmount clears the polling timer', async () => {
    vi.useFakeTimers();
    const wrapper = await mountLoginView();
    await flushPromises();

    await (wrapper.vm as any).switchLoginMode('wechat');
    await flushPromises();
    wrapper.unmount();

    vi.advanceTimersByTime(3000);
    await flushPromises();
    expect(mockAuthApi.getWechatScanStatus, 'unmounted view must not keep polling').not.toHaveBeenCalled();
  });
});

describe('authApi - WeChat endpoints', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('TC-AUTHAPI-WX-001: generateWechatQrcode posts to /auth/wechat/qrcode', async () => {
    mockClient.post.mockResolvedValueOnce({ data: { data: qrcodeFixture() } });
    const { authApi } = await vi.importActual<typeof import('../api/modules/auth.api')>('../api/modules/auth.api');

    await authApi.generateWechatQrcode();

    expect(mockClient.post, 'QR generation endpoint mismatch').toHaveBeenCalledWith('/auth/wechat/qrcode', {});
  });

  it('TC-AUTHAPI-WX-002: getWechatScanStatus gets /auth/wechat/status with the state param', async () => {
    mockClient.get.mockResolvedValueOnce({ data: { data: scanStatusFixture('pending') } });
    const { authApi } = await vi.importActual<typeof import('../api/modules/auth.api')>('../api/modules/auth.api');

    await authApi.getWechatScanStatus(WECHAT_STATE);

    expect(mockClient.get, 'status endpoint mismatch').toHaveBeenCalledWith('/auth/wechat/status', {
      params: { state: WECHAT_STATE },
    });
  });

  it('TC-AUTHAPI-WX-003: wechatMockScan posts to /auth/wechat/mock-scan', async () => {
    mockClient.post.mockResolvedValueOnce({ data: { data: { message: 'ok' } } });
    const { authApi } = await vi.importActual<typeof import('../api/modules/auth.api')>('../api/modules/auth.api');

    await authApi.wechatMockScan(WECHAT_STATE, 'confirm');

    expect(mockClient.post, 'mock-scan endpoint mismatch').toHaveBeenCalledWith('/auth/wechat/mock-scan', {
      state: WECHAT_STATE,
      action: 'confirm',
    });
  });
});
