// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

// ======================== Mock i18n (overrides the shared editor setup) ========================
const t = vi.fn((key: string) => key);
vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
}));

// ======================== Mock system auth store / user API ========================
const systemMock = vi.hoisted(() => ({
  authStore: {
    user: {
      id: 'user-1',
      username: 'alice',
      displayName: 'Alice',
      email: 'alice@example.com',
      role: 'admin',
    },
  },
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}));
vi.mock('@scada-editor/system', () => ({
  useAuthStore: () => systemMock.authStore,
  userApi: {
    updateProfile: systemMock.updateProfile,
    changePassword: systemMock.changePassword,
  },
}));

import UserProfileDialog from '../UserProfileDialog.vue';

let realDoc: Document;
let realWin: any;

function mountDialog() {
  return mount(UserProfileDialog, {
    props: { visible: true },
    global: { mocks: { $t: t } },
  });
}

describe('UserProfileDialog', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    systemMock.authStore.user = {
      id: 'user-1',
      username: 'alice',
      displayName: 'Alice',
      email: 'alice@example.com',
      role: 'admin',
    };
    systemMock.updateProfile.mockResolvedValue({ data: {} });
    systemMock.changePassword.mockResolvedValue({ data: {} });
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('close', () => {
    it('TC-PROFILE-CLOSE-001: close button emits close and clears feedback', async () => {
      const wrapper = mountDialog();
      const vm = wrapper.vm as any;
      vm.profileError = 'stale profile error';
      vm.passwordSuccess = 'stale password success';

      await wrapper.find('.modal-close').trigger('click');

      expect(wrapper.emitted('close'), 'close event should be emitted').toBeTruthy();
      expect(vm.profileError, 'profile error should be reset').toBe('');
      expect(vm.passwordSuccess, 'password success should be reset').toBe('');
    });
  });

  describe('profile update', () => {
    it('TC-PROFILE-UPDATE-001: submits the edited profile and syncs the store', async () => {
      systemMock.updateProfile.mockResolvedValueOnce({
        data: { displayName: 'Alice Updated', email: 'new@example.com' },
      });
      const wrapper = mountDialog();
      const vm = wrapper.vm as any;
      vm.profileForm.displayName = 'Alice Updated';
      vm.profileForm.email = 'new@example.com';

      await vm.handleUpdateProfile();
      await flushPromises();

      expect(systemMock.updateProfile, 'updateProfile should be called with the form values').toHaveBeenCalledWith({
        displayName: 'Alice Updated',
        email: 'new@example.com',
      });
      expect(systemMock.authStore.user.displayName, 'store user should be refreshed').toBe('Alice Updated');
      expect(wrapper.find('.form-success').exists(), 'success feedback should render').toBe(true);
    });
  });

  describe('password validation', () => {
    it('TC-PROFILE-PWD-001: missing old password blocks submission', async () => {
      const wrapper = mountDialog();
      const vm = wrapper.vm as any;
      vm.passwordForm.oldPassword = '';
      vm.passwordForm.newPassword = 'newPassword1';
      vm.passwordForm.confirmPassword = 'newPassword1';

      await vm.handleChangePassword();

      expect(vm.passwordError, 'old password is required').toBe('system.layout.oldPasswordRequired');
      expect(systemMock.changePassword, 'API must not be called').not.toHaveBeenCalled();
    });

    it('TC-PROFILE-PWD-002: new password shorter than 8 characters is rejected', async () => {
      const wrapper = mountDialog();
      const vm = wrapper.vm as any;
      vm.passwordForm.oldPassword = 'oldPassword1';
      vm.passwordForm.newPassword = 'short';
      vm.passwordForm.confirmPassword = 'short';

      await vm.handleChangePassword();

      expect(vm.passwordError, 'min length message mismatch').toBe('system.layout.passwordMinLength');
      expect(systemMock.changePassword, 'API must not be called').not.toHaveBeenCalled();
    });

    it('TC-PROFILE-PWD-003: mismatched confirmation is rejected', async () => {
      const wrapper = mountDialog();
      const vm = wrapper.vm as any;
      vm.passwordForm.oldPassword = 'oldPassword1';
      vm.passwordForm.newPassword = 'newPassword1';
      vm.passwordForm.confirmPassword = 'different1';

      await vm.handleChangePassword();

      expect(vm.passwordError, 'mismatch message mismatch').toBe('system.layout.passwordMismatch');
      expect(systemMock.changePassword, 'API must not be called').not.toHaveBeenCalled();
    });

    it('TC-PROFILE-PWD-004: valid form submits changePassword and clears the form', async () => {
      const wrapper = mountDialog();
      const vm = wrapper.vm as any;
      vm.passwordForm.oldPassword = 'oldPassword1';
      vm.passwordForm.newPassword = 'newPassword1';
      vm.passwordForm.confirmPassword = 'newPassword1';

      await vm.handleChangePassword();
      await flushPromises();

      expect(systemMock.changePassword, 'changePassword should be called').toHaveBeenCalledWith({
        oldPassword: 'oldPassword1',
        newPassword: 'newPassword1',
        confirmPassword: 'newPassword1',
      });
      expect(vm.passwordForm.newPassword, 'password form should be cleared').toBe('');
      expect(wrapper.find('.form-success').exists(), 'success feedback should render').toBe(true);
    });
  });
});
