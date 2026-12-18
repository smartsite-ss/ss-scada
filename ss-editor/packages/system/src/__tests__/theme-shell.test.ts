// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

// ======================== Shared mocks ========================
const { t, mockThemeManager, mockSetTheme, mockSystemApi } = vi.hoisted(() => ({
  t: vi.fn((key: string) => key),
  mockThemeManager: {
    applyThemeToDOM: vi.fn(),
    getCurrentThemeName: vi.fn(() => 'dark'),
    setTheme: vi.fn(),
  },
  mockSetTheme: vi.fn(),
  mockSystemApi: {
    getAllWithMeta: vi.fn(),
    getRestartRequired: vi.fn(),
    getRestartStatus: vi.fn(),
    updateConfigWithMeta: vi.fn(),
    clearRestartRequired: vi.fn(),
    triggerRestart: vi.fn(),
  },
}));

vi.mock('@scada-editor/core', () => ({
  themeManager: mockThemeManager,
  useTheme: () => ({
    colors: {
      primary: '#1677ff',
      secondary: '#52c41a',
      accent: '#722ed1',
      success: '#52c41a',
      warning: '#faad14',
      error: '#ff4d4f',
      background: '#ffffff',
      text: '#333333',
    },
    currentThemeName: { value: 'dark' },
    setTheme: mockSetTheme,
    availableThemes: ['light', 'dark', 'tech-light-blue'],
  }),
  useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
  useConfigStore: () => ({
    ui: { headerHeight: 60, sidebarWidth: 200, aiAssistantVisible: true },
    updateUIConfig: vi.fn(),
  }),
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock('../api/modules/system.api', () => ({ systemApi: mockSystemApi }));

vi.mock('../utils/messageBox', () => ({
  showConfirm: vi.fn(),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

vi.mock('@scada-editor/shared', () => ({
  SsLoading: {
    name: 'SsLoading',
    props: ['text'],
    template: '<div class="ss-loading-mock">{{ text }}</div>',
  },
}));

async function mountSettingsView() {
  const mod = await import('../views/settings/SettingsView.vue');
  return mount(mod.default, {
    global: {
      mocks: { $t: t },
      stubs: { 'router-link': { template: '<a class="router-link-stub"><slot /></a>' } },
    },
  });
}

describe('system theme shell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('theme/index exports', () => {
    it('exports initSystemTheme, themeManager and useTheme', async () => {
      const themeModule = await import('../theme/index');
      expect(typeof themeModule.initSystemTheme, 'initSystemTheme should be exported').toBe('function');
      expect(themeModule.themeManager, 'themeManager should be re-exported').toBe(mockThemeManager);
      expect(typeof themeModule.useTheme, 'useTheme should be re-exported').toBe('function');
    });

    it('applies the theme to the DOM when initSystemTheme is called', async () => {
      const { initSystemTheme } = await import('../theme/index');
      initSystemTheme();
      expect(mockThemeManager.applyThemeToDOM, 'applyThemeToDOM should be called').toHaveBeenCalledTimes(1);
    });
  });

  describe('SettingsView theme selection', () => {
    it('initializes selectedTheme from the active theme name', async () => {
      const wrapper = await mountSettingsView();
      await flushPromises();
      expect((wrapper.vm as any).selectedTheme, 'selectedTheme should follow currentThemeName').toBe('dark');
      wrapper.unmount();
    });

    it('calls setTheme with the selected theme when the change handler runs', async () => {
      const wrapper = await mountSettingsView();
      await flushPromises();
      const vm = wrapper.vm as any;
      vm.selectedTheme = 'tech-light-blue';
      vm.handleThemeChange();
      expect(mockSetTheme, 'setTheme should receive the selected theme').toHaveBeenCalledWith('tech-light-blue');
      wrapper.unmount();
    });

    it('calls setTheme when the theme select changes', async () => {
      const wrapper = await mountSettingsView();
      await flushPromises();
      const themeSelect = wrapper.find('select.theme-select');
      expect(themeSelect.exists(), 'theme select should be rendered').toBe(true);
      await themeSelect.setValue('light');
      expect(mockSetTheme, 'setTheme should follow the v-model change').toHaveBeenCalledWith('light');
      wrapper.unmount();
    });

    it('converts kebab-case theme names to camelCase for i18n keys', async () => {
      const wrapper = await mountSettingsView();
      await flushPromises();
      const vm = wrapper.vm as any;
      expect(vm.themeNameToCamel('tech-light-blue'), 'kebab-case should become camelCase').toBe('techLightBlue');
      expect(vm.themeNameToCamel('dark'), 'single word should stay unchanged').toBe('dark');
      wrapper.unmount();
    });
  });
});
