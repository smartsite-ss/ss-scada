// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { nextTick } from 'vue';
import { JSDOM } from 'jsdom';

// The editor test setup replaces document with a stub; restore a real jsdom document for mounting.
const realDom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

// ======================== Shared mocks ========================
const {
  t,
  mockThemeManager,
  mockUseThemeSwitch,
  mockConfigStore,
  mockAuthStore,
  mockMenuStore,
  mockRouter,
} = vi.hoisted(() => ({
  t: vi.fn((key: string) => key),
  mockThemeManager: {
    getCurrentThemeName: vi.fn(() => 'dark'),
    setTheme: vi.fn(),
    applyThemeToDOM: vi.fn(),
  },
  mockUseThemeSwitch: vi.fn(),
  mockConfigStore: {
    ui: { theme: 'dark', language: 'zh-CN', headerHeight: 60, sidebarWidth: 200, aiAssistantVisible: true },
    updateUIConfig: vi.fn(),
  },
  mockAuthStore: {
    user: { displayName: 'AdminUser' },
    menuIds: [],
    isAdmin: true,
    logout: vi.fn(),
  },
  mockMenuStore: {
    items: [],
    loadMenu: vi.fn(),
    filterByMenuIds: vi.fn(() => []),
  },
  mockRouter: {
    push: vi.fn(),
    replace: vi.fn(),
    resolve: vi.fn(() => ({ path: '/system' })),
  },
}));

vi.mock('@scada-editor/core', () => ({
  themeManager: mockThemeManager,
  i18n: { global: { locale: 'zh-CN', t } },
  useTheme: () => ({
    switchTheme: mockUseThemeSwitch,
    availableThemes: ['light', 'dark', 'tech-light-blue'],
  }),
  useConfigStore: () => mockConfigStore,
  useI18n: () => ({ t }),
  getJsonCookie: vi.fn(() => null),
  setJsonCookie: vi.fn(),
  getLocale: vi.fn(() => 'zh-CN'),
  setLocale: vi.fn(),
  LOCALE_OPTIONS: [
    { code: 'zh-CN', label: 'Chinese' },
    { code: 'en-US', label: 'English' },
  ],
  LANGUAGE_STORAGE_KEY: 'scada-language',
}));

vi.mock('@scada-editor/system', () => ({
  useAuthStore: () => mockAuthStore,
  useMenuStore: () => mockMenuStore,
  ConnectionBanner: {
    name: 'ConnectionBanner',
    template: '<div class="connection-banner-mock"></div>',
  },
}));

vi.mock('vue-router', () => ({
  useRouter: () => mockRouter,
  useRoute: () => ({ path: '/system', query: {} }),
}));

vi.mock('../../common/theme/ThemeProvider.vue', () => ({
  default: { name: 'EditorThemeProvider', template: '<div class="theme-provider-mock"><slot /></div>' },
}));
vi.mock('../../components/ai-assistant/FloatingAiPanel.vue', () => ({
  default: { name: 'FloatingAiPanel', template: '<div class="ai-panel-mock"></div>' },
}));
vi.mock('../../common/UserProfileDialog.vue', () => ({
  default: { name: 'UserProfileDialog', template: '<div class="profile-dialog-mock"></div>' },
}));
vi.mock('../../common/SystemMenuIcon.vue', () => ({
  default: { name: 'SystemMenuIcon', template: '<span class="menu-icon-mock"></span>' },
}));

const GLOBAL_STUBS = {
  FloatingAiPanel: true,
  UserProfileDialog: true,
  SystemMenuIcon: true,
  ConnectionBanner: true,
  'router-view': {
    name: 'RouterViewStub',
    setup(_: any, { slots }: any) {
      return () => slots.default?.({ Component: null, route: { path: '/system' } });
    },
  },
  'router-link': { name: 'RouterLinkStub', template: '<a class="router-link-stub"><slot /></a>' },
};

async function mountLayout() {
  const mod = await import('../SystemLayout.vue');
  return mount(mod.default, {
    global: {
      mocks: { $t: t },
      stubs: GLOBAL_STUBS,
    },
  });
}

describe('SystemLayout theme switching', () => {
  beforeAll(() => {
    vi.stubGlobal('document', realDom.window.document);
    vi.stubGlobal('window', realDom.window);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockConfigStore.ui.theme = 'dark';
    mockThemeManager.getCurrentThemeName.mockReturnValue('dark');
  });

  describe('theme dropdown', () => {
    it('renders the theme switch button', async () => {
      const wrapper = await mountLayout();
      await flushPromises();
      expect(wrapper.find('.theme-btn').exists(), 'theme button should be rendered').toBe(true);
      wrapper.unmount();
    });

    it('toggles the theme dropdown open and closed', async () => {
      const wrapper = await mountLayout();
      await flushPromises();
      const vm = wrapper.vm as any;
      expect(vm.showThemeDropdown, 'dropdown should start closed').toBe(false);
      vm.toggleThemeDropdown();
      await nextTick();
      expect(vm.showThemeDropdown, 'dropdown should be open').toBe(true);
      expect(wrapper.find('.theme-dropdown-menu').exists(), 'dropdown menu should be rendered').toBe(true);
      vm.toggleThemeDropdown();
      expect(vm.showThemeDropdown, 'dropdown should be closed').toBe(false);
      wrapper.unmount();
    });

    it('renders one option per available theme', async () => {
      const wrapper = await mountLayout();
      await flushPromises();
      (wrapper.vm as any).toggleThemeDropdown();
      await flushPromises();
      expect(wrapper.findAll('.theme-dropdown-item').length, 'three theme options should be rendered').toBe(3);
      wrapper.unmount();
    });

    it('closing the language dropdown also closes the theme dropdown', async () => {
      const wrapper = await mountLayout();
      await flushPromises();
      const vm = wrapper.vm as any;
      vm.toggleThemeDropdown();
      vm.toggleLanguageDropdown();
      expect(vm.showThemeDropdown, 'theme dropdown should be closed').toBe(false);
      expect(vm.showLanguageDropdown, 'language dropdown should be open').toBe(true);
      wrapper.unmount();
    });
  });

  describe('switchTheme', () => {
    it('delegates to the core theme switch and closes the dropdown', async () => {
      const wrapper = await mountLayout();
      await flushPromises();
      const vm = wrapper.vm as any;
      vm.toggleThemeDropdown();
      vm.switchTheme('tech-light-blue');
      expect(mockUseThemeSwitch, 'core switchTheme should be called').toHaveBeenCalledWith('tech-light-blue');
      expect(vm.showThemeDropdown, 'dropdown should close after switching').toBe(false);
      wrapper.unmount();
    });

    it('switches theme when a dropdown option is clicked', async () => {
      const wrapper = await mountLayout();
      await flushPromises();
      (wrapper.vm as any).toggleThemeDropdown();
      await flushPromises();
      const options = wrapper.findAll('.theme-dropdown-item');
      await options[0].trigger('click');
      expect(mockUseThemeSwitch, 'core switchTheme should be called').toHaveBeenCalledWith('light');
      wrapper.unmount();
    });

    it('derives the active theme from the config store', async () => {
      const wrapper = await mountLayout();
      await flushPromises();
      expect((wrapper.vm as any).currentTheme, 'currentTheme should come from configStore').toBe('dark');
      wrapper.unmount();
    });

    it('converts kebab-case theme names for i18n keys', async () => {
      const wrapper = await mountLayout();
      await flushPromises();
      const vm = wrapper.vm as any;
      expect(vm.themeNameToCamel('tech-dark-blue'), 'kebab-case should become camelCase').toBe('techDarkBlue');
      wrapper.unmount();
    });
  });

  describe('mount theme synchronization', () => {
    it('applies the theme to the DOM on mount', async () => {
      const wrapper = await mountLayout();
      await flushPromises();
      expect(mockThemeManager.applyThemeToDOM, 'applyThemeToDOM should be called').toHaveBeenCalled();
      wrapper.unmount();
    });

    it('sets a theme from config when it differs from the active one', async () => {
      mockConfigStore.ui.theme = 'light';
      mockThemeManager.getCurrentThemeName.mockReturnValue('dark');
      const wrapper = await mountLayout();
      await flushPromises();
      expect(mockThemeManager.setTheme, 'config theme should be applied').toHaveBeenCalledWith('light');
      wrapper.unmount();
    });

    it('does not reset the theme when config already matches', async () => {
      mockConfigStore.ui.theme = 'dark';
      mockThemeManager.getCurrentThemeName.mockReturnValue('dark');
      const wrapper = await mountLayout();
      await flushPromises();
      expect(mockThemeManager.setTheme, 'setTheme should be skipped').not.toHaveBeenCalled();
      wrapper.unmount();
    });
  });
});
