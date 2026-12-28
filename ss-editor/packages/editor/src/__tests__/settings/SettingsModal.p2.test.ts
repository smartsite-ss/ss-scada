// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nextTick } from 'vue';
import { shallowMount } from '@vue/test-utils';
import SettingsModal from '../../settings/SettingsModal.vue';

const h = vi.hoisted(() => ({
  configStore: { resetConfig: vi.fn() },
  eventBus: { emit: vi.fn(), on: vi.fn(), off: vi.fn() },
}));

vi.mock('@scada-editor/core', () => ({
  useConfigStore: () => h.configStore,
  eventBus: h.eventBus,
  i18n: {
    global: {
      t: (key: string) => key,
    },
  },
}));

function makeStub(name: string) {
  return {
    name,
    template: `<div class="stub-${name.toLowerCase()}" />`,
  };
}

const InterfaceTabStub = makeStub('InterfaceTab');
const CanvasTabStub = makeStub('CanvasTab');
const ToolsTabStub = makeStub('ToolsTab');
const ShortcutsTabStub = makeStub('ShortcutsTab');
const LayoutTabStub = makeStub('LayoutTab');
const ConfigTabStub = makeStub('ConfigTab');

const stubs = {
  InterfaceTab: InterfaceTabStub,
  CanvasTab: CanvasTabStub,
  ToolsTab: ToolsTabStub,
  ShortcutsTab: ShortcutsTabStub,
  LayoutTab: LayoutTabStub,
  ConfigTab: ConfigTabStub,
};

function mountModal(visible = true) {
  return shallowMount(SettingsModal, {
    props: { visible },
    global: {
      mocks: { $t: (key: string) => key },
      stubs,
    },
  });
}

describe('SettingsModal P2 component behavior', () => {
  beforeEach(() => {
    h.configStore.resetConfig.mockReset();
    h.eventBus.emit.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should not render the overlay when hidden', () => {
    const wrapper = mountModal(false);
    expect(wrapper.find('.settings-modal-overlay').exists()).toBe(false);
    expect(wrapper.find('.settings-modal').exists()).toBe(false);
  });

  it('should render the overlay, title and all six tabs when visible', () => {
    const wrapper = mountModal();
    expect(wrapper.find('.settings-modal-overlay').exists()).toBe(true);
    expect(wrapper.find('.title-text').text()).toBe('settings.title');

    const labels = wrapper.findAll('.tab-button .tab-text').map((node) => node.text());
    expect(labels).toEqual([
      'settings.interface',
      'settings.canvas',
      'settings.tools',
      'settings.shortcutsTab',
      'settings.layout',
      'settings.config',
    ]);
  });

  it('should render the interface tab by default and mark it active', () => {
    const wrapper = mountModal();
    expect(wrapper.findComponent(InterfaceTabStub).exists()).toBe(true);
    expect(wrapper.findAll('.tab-button')[0].classes()).toContain('active');
    expect(wrapper.findAll('.tab-button').filter((b) => b.classes().includes('active'))).toHaveLength(1);
  });

  it('should switch to each tab and render only the matching panel', async () => {
    const wrapper = mountModal();
    const tabStubs = [
      [1, CanvasTabStub],
      [2, ToolsTabStub],
      [3, ShortcutsTabStub],
      [4, LayoutTabStub],
      [5, ConfigTabStub],
    ] as const;

    for (const [index, stub] of tabStubs) {
      await wrapper.findAll('.tab-button')[index].trigger('click');
      expect(wrapper.findComponent(stub).exists()).toBe(true);
      expect(wrapper.findComponent(InterfaceTabStub).exists()).toBe(false);
      expect(wrapper.findAll('.tab-button')[index].classes()).toContain('active');
    }
  });

  it('should emit close when the overlay itself is clicked', async () => {
    const wrapper = mountModal();
    await wrapper.find('.settings-modal-overlay').trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('should not emit close when clicking inside the modal panel', async () => {
    const wrapper = mountModal();
    await wrapper.find('.settings-modal').trigger('click');
    await wrapper.find('.settings-content').trigger('click');
    expect(wrapper.emitted('close')).toBeUndefined();
  });

  it('should emit close when clicking the close button', async () => {
    const wrapper = mountModal();
    await wrapper.find('.close-button').trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('should emit close when clicking cancel', async () => {
    const wrapper = mountModal();
    const cancelButton = wrapper.findAll('.footer-button').find((b) => b.text().includes('settings.cancel'));
    expect(cancelButton).toBeDefined();
    await cancelButton!.trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);
    expect(h.eventBus.emit).not.toHaveBeenCalled();
  });

  it('should emit settings-confirm on the event bus and then close', async () => {
    const wrapper = mountModal();
    const confirmButton = wrapper.findAll('.footer-button').find((b) => b.text().includes('settings.confirm'));
    expect(confirmButton).toBeDefined();
    await confirmButton!.trigger('click');
    expect(h.eventBus.emit).toHaveBeenCalledWith('settings-confirm', null);
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('should reset the configuration when the reset confirmation is accepted', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const wrapper = mountModal();
    const resetButton = wrapper.findAll('.footer-button').find((b) => b.text().includes('settings.reset'));
    expect(resetButton).toBeDefined();
    await resetButton!.trigger('click');
    expect(confirmSpy).toHaveBeenCalledWith('settings.confirmResetSettings');
    expect(h.configStore.resetConfig).toHaveBeenCalledTimes(1);
  });

  it('should skip resetting when the reset confirmation is dismissed', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const wrapper = mountModal();
    const resetButton = wrapper.findAll('.footer-button').find((b) => b.text().includes('settings.reset'));
    await resetButton!.trigger('click');
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(h.configStore.resetConfig).not.toHaveBeenCalled();
  });

  it('should close on Escape after the modal becomes visible', async () => {
    const wrapper = mountModal(false);
    await wrapper.setProps({ visible: true });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('should ignore non-Escape keys while visible', async () => {
    const wrapper = mountModal(false);
    await wrapper.setProps({ visible: true });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(wrapper.emitted('close')).toBeUndefined();
  });

  it('should remove the Escape listener when hidden again', async () => {
    const wrapper = mountModal(false);
    await wrapper.setProps({ visible: true });
    await wrapper.setProps({ visible: false });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(wrapper.emitted('close')).toBeUndefined();
  });

  it('should reset the active tab to interface when reopened', async () => {
    const wrapper = mountModal(false);
    await wrapper.setProps({ visible: true });
    await wrapper.findAll('.tab-button')[1].trigger('click');
    expect(wrapper.findComponent(CanvasTabStub).exists()).toBe(true);

    await wrapper.setProps({ visible: false });
    await wrapper.setProps({ visible: true });
    await nextTick();

    expect(wrapper.findComponent(InterfaceTabStub).exists()).toBe(true);
    expect(wrapper.findComponent(CanvasTabStub).exists()).toBe(false);
    expect(wrapper.findAll('.tab-button')[0].classes()).toContain('active');
  });
});
