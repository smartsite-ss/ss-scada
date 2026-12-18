// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';

// ======================== Mock i18n (component imports useI18n from @scada-editor/core) ========================
const t = vi.fn((key: string) => key);
vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t }),
}));

// ======================== Helpers ========================
const SCRIPT_FIXTURES = [
  { id: 'script-1', name: 'OnDataChanged' },
  { id: 'script-2', name: 'OnAlarmTriggered' },
] as any;

const EXISTING_BINDING = {
  eventFullName: 'data:changed',
  scriptId: 'script-1',
  condition: 'value > 50',
};

async function mountPanel(modelValue: any[] = []) {
  const mod = await import('../EventBindingPanel.vue');
  return mount(mod.default, {
    props: { modelValue, scripts: SCRIPT_FIXTURES },
    global: { mocks: { $t: t } },
  });
}

describe('EventBindingPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('event groups', () => {
    it('offers exactly five event groups', async () => {
      const wrapper = await mountPanel();
      const groups = (wrapper.vm as any).eventGroups;
      expect(groups.length, 'five groups should be defined').toBe(5);
      expect(groups.map((g: any) => g.label), 'group labels should come from i18n keys').toEqual([
        'eventBinding.eventGroups.data',
        'eventBinding.eventGroups.alarm',
        'eventBinding.eventGroups.graphic',
        'eventBinding.eventGroups.system',
        'eventBinding.eventGroups.timer',
      ]);
    });

    it('groups events by data, alarm, graphic, system and timer', async () => {
      const wrapper = await mountPanel();
      const groups = (wrapper.vm as any).eventGroups;
      expect(groups[0].events.map((e: any) => e.fullName), 'data group events').toEqual([
        'data:changed', 'data:quality:bad', 'data:timeout',
      ]);
      expect(groups[1].events.map((e: any) => e.fullName), 'alarm group events').toEqual([
        'alarm:triggered', 'alarm:acknowledged', 'alarm:cleared',
      ]);
      expect(groups[2].events.map((e: any) => e.fullName), 'graphic group events').toEqual([
        'graphic:click', 'graphic:doubleClick', 'graphic:mouseEnter', 'graphic:mouseLeave',
      ]);
      expect(groups[3].events.map((e: any) => e.fullName), 'system group events').toEqual([
        'page:loaded', 'page:unloaded', 'page:switched', 'system:online', 'system:offline',
      ]);
      expect(groups[4].events.map((e: any) => e.fullName), 'timer group events').toEqual([
        'timer:tick', 'timer:minute', 'timer:hour',
      ]);
    });

    it('resolves the selected event across all groups', async () => {
      const wrapper = await mountPanel();
      const vm = wrapper.vm as any;
      vm.selectedEventType = 'timer:hour';
      expect(vm.selectedEvent.fullName, 'timer event should be found').toBe('timer:hour');
      vm.selectedEventType = 'unknown:event';
      expect(vm.selectedEvent, 'unknown event should resolve to null').toBeNull();
    });

    it('returns the event label or falls back to the full name', async () => {
      const wrapper = await mountPanel();
      const vm = wrapper.vm as any;
      expect(vm.getEventLabel('alarm:triggered'), 'known label should be resolved').toBe('eventBinding.events.alarmTriggered');
      expect(vm.getEventLabel('custom:event'), 'unknown label should fall back').toBe('custom:event');
    });

    it('returns the script name or falls back to the script id', async () => {
      const wrapper = await mountPanel();
      const vm = wrapper.vm as any;
      expect(vm.getScriptName('script-2'), 'known script name should be resolved').toBe('OnAlarmTriggered');
      expect(vm.getScriptName('script-404'), 'unknown script should fall back to its id').toBe('script-404');
    });
  });

  describe('canAdd', () => {
    it('is false when either the event type or the script is missing', async () => {
      const wrapper = await mountPanel();
      const vm = wrapper.vm as any;
      expect(vm.canAdd, 'empty selection should not be addable').toBeFalsy();
      vm.selectedEventType = 'data:changed';
      expect(vm.canAdd, 'script missing should not be addable').toBeFalsy();
      vm.selectedEventType = '';
      vm.selectedScriptId = 'script-1';
      expect(vm.canAdd, 'event missing should not be addable').toBeFalsy();
    });

    it('is true once both an event type and a script are selected', async () => {
      const wrapper = await mountPanel();
      const vm = wrapper.vm as any;
      vm.selectedEventType = 'data:changed';
      vm.selectedScriptId = 'script-1';
      expect(vm.canAdd, 'complete selection should be addable').toBeTruthy();
    });
  });

  describe('addBinding', () => {
    it('adds a binding and emits the updated list', async () => {
      const wrapper = await mountPanel();
      const vm = wrapper.vm as any;
      vm.selectedEventType = 'alarm:triggered';
      vm.selectedScriptId = 'script-2';
      vm.condition = 'value > 80';

      vm.addBinding();

      expect(wrapper.emitted('update:modelValue'), 'update:modelValue should be emitted').toBeTruthy();
      expect(wrapper.emitted('update:modelValue')![0], 'emitted binding list').toEqual([[
        { eventFullName: 'alarm:triggered', scriptId: 'script-2', condition: 'value > 80' },
      ]]);
      expect(vm.selectedEventType, 'event selection should be reset').toBe('');
      expect(vm.selectedScriptId, 'script selection should be reset').toBe('');
      expect(vm.condition, 'condition should be reset').toBe('');
    });

    it('omits the condition field when no condition was entered', async () => {
      const wrapper = await mountPanel();
      const vm = wrapper.vm as any;
      vm.selectedEventType = 'timer:tick';
      vm.selectedScriptId = 'script-1';
      vm.addBinding();
      expect(wrapper.emitted('update:modelValue')![0][0][0].condition, 'condition should be undefined').toBeUndefined();
    });

    it('does not add a duplicate of an existing binding', async () => {
      const wrapper = await mountPanel([EXISTING_BINDING]);
      const vm = wrapper.vm as any;
      vm.selectedEventType = 'data:changed';
      vm.selectedScriptId = 'script-1';
      vm.condition = 'value > 50';

      vm.addBinding();

      expect(wrapper.emitted('update:modelValue'), 'duplicate should not emit').toBeFalsy();
      expect(vm.bindings.length, 'binding count should stay at one').toBe(1);
    });

    it('allows the same event with a different script', async () => {
      const wrapper = await mountPanel([EXISTING_BINDING]);
      const vm = wrapper.vm as any;
      vm.selectedEventType = 'data:changed';
      vm.selectedScriptId = 'script-2';
      vm.condition = 'value > 50';
      vm.addBinding();
      expect(vm.bindings.length, 'a different script should be addable').toBe(2);
      expect(wrapper.emitted('update:modelValue'), 'update should be emitted').toBeTruthy();
    });

    it('ignores add when canAdd is false', async () => {
      const wrapper = await mountPanel();
      const vm = wrapper.vm as any;
      vm.addBinding();
      expect(wrapper.emitted('update:modelValue'), 'no emission without a complete selection').toBeFalsy();
      expect(vm.bindings.length, 'no binding should be added').toBe(0);
    });
  });

  describe('removeBinding and clearAll', () => {
    const initialBindings = [
      EXISTING_BINDING,
      { eventFullName: 'alarm:triggered', scriptId: 'script-2' },
      { eventFullName: 'timer:tick', scriptId: 'script-1' },
    ];

    it('removes the binding at the requested index', async () => {
      const wrapper = await mountPanel(initialBindings);
      const vm = wrapper.vm as any;
      vm.removeBinding(1);
      expect(vm.bindings.map((b: any) => b.eventFullName), 'middle binding should be removed').toEqual([
        'data:changed', 'timer:tick',
      ]);
      expect(wrapper.emitted('update:modelValue')![0][0], 'emitted list should have two items').toHaveLength(2);
    });

    it('clearAll emits an empty list', async () => {
      const wrapper = await mountPanel(initialBindings);
      const vm = wrapper.vm as any;
      vm.clearAll();
      expect(vm.bindings, 'local bindings should be empty').toEqual([]);
      expect(wrapper.emitted('update:modelValue')![0], 'emitted list should be empty').toEqual([[]]);
    });
  });

  describe('modelValue synchronization', () => {
    it('replaces local bindings when the parent model changes', async () => {
      const wrapper = await mountPanel([EXISTING_BINDING]);
      const vm = wrapper.vm as any;
      expect(vm.bindings.length, 'initial binding should be present').toBe(1);
      await wrapper.setProps({ modelValue: [] });
      expect(vm.bindings.length, 'bindings should follow the new prop').toBe(0);
    });
  });
});
