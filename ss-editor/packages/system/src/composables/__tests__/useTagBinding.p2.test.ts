// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { reactive } from 'vue';
import { setActivePinia, createPinia } from 'pinia';
import { useProjectStore } from '../../stores/project.store';
import { useTagBinding } from '../useTagBinding';
import type { SelectableVariable } from '../../components/tag-variable/types';

const variable: SelectableVariable = {
  deviceId: 'd1',
  deviceCode: 'DEV-01',
  deviceName: 'Pump 1',
  tagId: 'tag-1',
  tagName: 'Temperature',
  dataType: 'float',
};

const makeProps = (customProps: Record<string, any> = {}) => ({
  graphicProperties: reactive({ config: { customProps } }),
});

describe('useTagBinding P2 boundary, mode and exception branches', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    useProjectStore().currentProject = { projectId: 'p1' } as any;
  });

  describe('flat mode', () => {
    it('writes flat fields and extraFields into customProps and emits once', () => {
      const emit = vi.fn();
      const binding = useTagBinding(makeProps(), emit, {
        mode: 'flat',
        extraFields: (v) => ({ unit: 'C', tagName: v.tagName }),
      });

      expect(binding.current.value).toBeNull();
      binding.addVariable(variable);

      expect(emit).toHaveBeenCalledTimes(1);
      expect(binding.current.value).toEqual({
        projectId: 'p1',
        deviceId: 'd1',
        deviceCode: 'DEV-01',
        deviceName: 'Pump 1',
        tagId: 'tag-1',
        tagName: 'Temperature',
        dataType: 'float',
      });
      expect(binding.bindLabel(binding.current.value!)).toBe('Pump 1.Temperature');
    });

    it('replaces flat binding via clearBind and resets dataType to float', () => {
      const emit = vi.fn();
      const props = makeProps({ tagId: 'tag-1', deviceName: 'Pump 1', dataType: 'int' });
      const binding = useTagBinding(props, emit, { mode: 'flat' });

      binding.clearBind();

      expect(emit).toHaveBeenCalledTimes(1);
      expect(props.graphicProperties.config.customProps).toMatchObject({
        tagId: '',
        deviceId: '',
        deviceCode: '',
        deviceName: '',
        dataType: 'float',
      });
      expect(binding.current.value).toBeNull();
    });

    it('does not throw or emit when graphicProperties has no config', () => {
      const emit = vi.fn();
      const binding = useTagBinding({ graphicProperties: {} }, emit, { mode: 'flat' });

      expect(() => binding.addVariable(variable)).not.toThrow();
      expect(() => binding.clearBind()).not.toThrow();
      expect(emit).not.toHaveBeenCalled();
    });
  });

  describe('array-single and array-multiple modes', () => {
    it('replaces existing tags in array-single mode', () => {
      const emit = vi.fn();
      const props = makeProps({ tags: [{ tagId: 'old' }] });
      const binding = useTagBinding(props, emit, { mode: 'array-single' });

      binding.addVariable(variable);

      expect(props.graphicProperties.config.customProps.tags).toHaveLength(1);
      expect(props.graphicProperties.config.customProps.tags[0].tagId).toBe('tag-1');
      expect(emit).toHaveBeenCalledTimes(1);
    });

    it('deduplicates by tagId in array-multiple mode and appends distinct tags', () => {
      const emit = vi.fn();
      const props = makeProps({ tags: [{ tagId: 'tag-1', tagName: 'Temperature' }] });
      const binding = useTagBinding(props, emit, { mode: 'array-multiple' });

      binding.addVariable(variable);
      expect(props.graphicProperties.config.customProps.tags).toHaveLength(1);
      // Duplicate is ignored, but mutateTags still writes the list and emits
      expect(emit).toHaveBeenCalledTimes(1);

      binding.addVariable({ ...variable, tagId: 'tag-2', tagName: 'Pressure' });
      expect(props.graphicProperties.config.customProps.tags).toHaveLength(2);
      expect(emit).toHaveBeenCalledTimes(2);
    });

    it('assigns cycling default series styles when withStyle is enabled', () => {
      const emit = vi.fn();
      const props = makeProps({ tags: [] });
      const binding = useTagBinding(props, emit, { mode: 'array-multiple', withStyle: true });

      for (let i = 0; i < 12; i++) {
        binding.addVariable({ ...variable, tagId: `tag-${i}` });
      }

      const tags = props.graphicProperties.config.customProps.tags;
      expect(tags).toHaveLength(12);
      expect(tags[0].style).toBeDefined();
      expect(tags[0].style.lineStyle.color).not.toBe(tags[1].style.lineStyle.color);
      // The 8-color palette cycles back on the 9th series
      expect(tags[8].style.lineStyle.color).toBe(tags[0].style.lineStyle.color);
      expect(tags[11].style.lineStyle.color).toBe(tags[3].style.lineStyle.color);
    });

    it('treats non-array tags as empty and handles removeTag/clearTag boundaries', () => {
      const emit = vi.fn();
      const props = makeProps({ tags: 'invalid' });
      const binding = useTagBinding(props, emit, { mode: 'array-multiple' });

      expect(binding.tags.value).toEqual([]);
      binding.removeTag(0);
      expect(props.graphicProperties.config.customProps.tags).toEqual([]);

      binding.addVariable(variable);
      binding.removeTag(0);
      expect(props.graphicProperties.config.customProps.tags).toEqual([]);

      binding.addVariable(variable);
      binding.clearTag();
      expect(props.graphicProperties.config.customProps.tags).toEqual([]);
    });

    it('formats bindLabel without device name and for missing tagName', () => {
      const binding = useTagBinding(makeProps(), vi.fn(), { mode: 'array-multiple' });

      expect(binding.bindLabel({ tagId: 't1' } as any)).toBe('t1');
      expect(binding.bindLabel({ tagId: 't2', deviceCode: 'PLC-1' } as any)).toBe('PLC-1.t2');
      expect(binding.bindLabel({ tagId: 't3', tagName: 'Flow', deviceName: 'Line A' } as any))
        .toBe('Line A.Flow');
    });

    it('falls back to the current project ID when customProps omits projectId', () => {
      const binding = useTagBinding(makeProps({ tagId: 'tag-x' }), vi.fn(), { mode: 'flat' });

      expect(binding.current.value?.projectId).toBe('p1');
      expect(binding.current.value?.dataType).toBe('float');
    });
  });
});
