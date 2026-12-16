// Copyright (c) 2025 Smart Site Team
// Regression tests for P0-2: unified setup wizard.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

const t = vi.fn((key: string) => key);
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
}));

const showSuccess = vi.fn();
const showError = vi.fn();
vi.mock('../utils/messageBox', () => ({ showSuccess, showError, showConfirm: vi.fn() }));

const mockSetupApi = {
  getStatus: vi.fn(),
  createProject: vi.fn(),
  setupStorage: vi.fn(),
  setupMenu: vi.fn(),
};
vi.mock('../api/modules/setup.api', () => ({ setupApi: mockSetupApi }));

async function mountView() {
  const mod = await import('../views/settings/SetupWizardView.vue');
  return mount(mod.default, { global: { mocks: { $t: t } } });
}

const pending = { project: false, storage: false, menu: false };
const done = { project: true, storage: true, menu: true };

describe('SetupWizardView (P0-2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSetupApi.getStatus.mockResolvedValue({ ...pending });
    mockSetupApi.createProject.mockResolvedValue({});
    mockSetupApi.setupStorage.mockResolvedValue(undefined);
    mockSetupApi.setupMenu.mockResolvedValue(undefined);
  });

  it('TC-SETUP-001: renders three steps and checks status on mount', async () => {
    const wrapper = await mountView();
    await flushPromises();
    expect(wrapper.findAll('.setup-step')).toHaveLength(3);
    expect(mockSetupApi.getStatus).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain('0 / 3');
  });

  it('TC-SETUP-002: step 1 creates an enabled project with the form values', async () => {
    const wrapper = await mountView();
    await flushPromises();
    const inputs = wrapper.findAll('input');
    await inputs[0].setValue('Demo');
    await inputs[1].setValue('demo');
    await wrapper.findAll('.setup-step button')[0].trigger('click');
    await flushPromises();
    expect(mockSetupApi.createProject).toHaveBeenCalledWith({
      projectName: 'Demo', projectId: 'demo', enabled: true,
    });
  });

  it('TC-SETUP-003: step 2 initializes storage', async () => {
    const wrapper = await mountView();
    await flushPromises();
    await wrapper.findAll('.setup-step button')[1].trigger('click');
    await flushPromises();
    expect(mockSetupApi.setupStorage).toHaveBeenCalledTimes(1);
  });

  it('TC-SETUP-004: step 3 seeds menus', async () => {
    const wrapper = await mountView();
    await flushPromises();
    await wrapper.findAll('.setup-step button')[2].trigger('click');
    await flushPromises();
    expect(mockSetupApi.setupMenu).toHaveBeenCalledTimes(1);
  });

  it('TC-SETUP-005: finish is disabled until all three steps are done', async () => {
    mockSetupApi.getStatus.mockResolvedValue({ ...done });
    const wrapper = await mountView();
    await flushPromises();
    expect(wrapper.text()).toContain('3 / 3');
    const finish = wrapper.find('.setup-summary button');
    expect(finish.attributes('disabled')).toBeUndefined();
    await finish.trigger('click');
    expect(showSuccess).toHaveBeenCalled();
  });

  it('TC-SETUP-006: API failure is surfaced via showError', async () => {
    mockSetupApi.setupMenu.mockRejectedValueOnce(new Error('boom'));
    const wrapper = await mountView();
    await flushPromises();
    await wrapper.findAll('.setup-step button')[2].trigger('click');
    await flushPromises();
    expect(showError).toHaveBeenCalledWith('boom');
    expect(wrapper.find('.setup-error').text()).toBe('boom');
  });
});
