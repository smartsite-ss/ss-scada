// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getCategoryConfig,
  getBundledCategoryIds,
  getDirectoryCategoryIds,
  getAllCategoryIds,
  getPrimaryCategories,
  getThreeLevelCategoryTree,
  getPluginCategories,
} from '../pluginCategories';

const { mockPrimaryCategories, mockGraphics } = vi.hoisted(() => ({
  // Deliberately unsorted so the loader's order sorting can be asserted.
  mockPrimaryCategories: [
    { id: 'decoration', label: '装饰组件', labelEn: 'Decoration', icon: 'BgColorsOutlined', order: 4, secondaryMapping: ['decorates_borders', 'decorates_head'] },
    { id: 'general', label: '通用组件', labelEn: 'General', icon: 'AppstoreOutlined', order: 1, secondaryMapping: ['basic', 'system'] },
    { id: 'chart', label: '图表组件', labelEn: 'Charts', icon: 'LineChartOutlined', order: 2, secondaryMapping: ['chart'] },
    { id: 'industrial', label: '工业组件', labelEn: 'Industrial', icon: 'SettingOutlined', order: 3, secondaryMapping: ['industrial', 'svg'] },
  ] as any[],
  mockGraphics: [
    { type: 'button', name: 'Button', category: 'basic' },
    { type: 'gauge', name: 'Gauge', category: 'chart' },
    { type: 'valve', name: 'Valve', category: 'industrial' },
    { type: 'pump', name: 'Pump', category: 'mines' },
    { type: 'mystery', name: 'Mystery', category: 'not-in-config' },
  ] as any[],
}));

vi.mock('@scada-editor/plugin-sdk', () => ({
  primaryCategories: mockPrimaryCategories,
  GraphicFactory: {
    getGraphicTypes: () => mockGraphics,
  },
}));

describe('pluginCategories', () => {
  beforeEach(() => {
    mockGraphics.splice(0, mockGraphics.length,
      { type: 'button', name: 'Button', category: 'basic' },
      { type: 'gauge', name: 'Gauge', category: 'chart' },
      { type: 'valve', name: 'Valve', category: 'industrial' },
      { type: 'pump', name: 'Pump', category: 'mines' },
      { type: 'mystery', name: 'Mystery', category: 'not-in-config' },
    );
  });

  describe('category config from categories.json', () => {
    it('loads every configured category', () => {
      const config = getCategoryConfig();
      expect(config).toHaveLength(12);
      expect(config.find((c) => c.id === 'basic')?.deployMode).toBe('bundled');
    });

    it('lists bundled category ids', () => {
      const ids = getBundledCategoryIds();
      expect(ids).toHaveLength(7);
      expect(ids).toContain('basic');
      expect(ids).not.toContain('electric');
    });

    it('lists directory-based category ids', () => {
      const ids = getDirectoryCategoryIds();
      expect(ids).toHaveLength(5);
      expect(ids).toContain('electric');
      expect(ids).not.toContain('basic');
    });

    it('returns all category ids without overlap between deploy modes', () => {
      const all = getAllCategoryIds();
      expect(all).toHaveLength(12);
      expect(new Set(all).size).toBe(12);
      expect(getBundledCategoryIds().concat(getDirectoryCategoryIds()).sort()).toEqual([...all].sort());
    });

    it('maps category ids to plugin category objects', () => {
      const categories = getPluginCategories();
      expect(categories).toHaveLength(getAllCategoryIds().length);
      expect(categories).toContainEqual({ id: 'form' });
    });
  });

  describe('primary categories', () => {
    it('sorts primaries by their configured order', () => {
      expect(getPrimaryCategories().map((p) => p.id)).toEqual([
        'general', 'chart', 'industrial', 'decoration',
      ]);
    });

    it('preserves all primary category fields', () => {
      const first = getPrimaryCategories()[0];
      expect(first).toMatchObject({
        id: 'general',
        label: '通用组件',
        labelEn: 'General',
        icon: 'AppstoreOutlined',
        order: 1,
        secondaryMapping: ['basic', 'system'],
      });
    });
  });

  describe('three-level category tree', () => {
    it('builds one tree node per primary category in sorted order', () => {
      const tree = getThreeLevelCategoryTree();
      expect(tree).toHaveLength(4);
      expect(tree.map((node) => node.primary.id)).toEqual([
        'general', 'chart', 'industrial', 'decoration',
      ]);
    });

    it('groups graphics under their mapped secondary category', () => {
      const tree = getThreeLevelCategoryTree();
      const general = tree.find((node) => node.primary.id === 'general')!;
      const basic = general.secondaries.find((sec) => sec.id === 'basic')!;
      expect(basic.name).toBe('basic');
      expect(basic.graphics.map((g) => g.type)).toEqual(['button']);

      const chart = tree.find((node) => node.primary.id === 'chart')!;
      expect(chart.secondaries.find((sec) => sec.id === 'chart')?.graphics[0].type).toBe('gauge');
    });

    it('falls back to the general primary for unmapped secondary directories', () => {
      const general = getThreeLevelCategoryTree().find((node) => node.primary.id === 'general')!;
      const mines = general.secondaries.find((sec) => sec.id === 'mines')!;
      expect(mines.graphics.map((g) => g.type)).toEqual(['pump']);
    });

    it('ignores graphics whose category is absent from the config', () => {
      const allGraphics = getThreeLevelCategoryTree()
        .flatMap((node) => node.secondaries)
        .flatMap((sec) => sec.graphics);
      expect(allGraphics.map((g) => g.type)).not.toContain('mystery');
    });

    it('produces empty secondary lists when there are no registered graphics', () => {
      mockGraphics.splice(0, mockGraphics.length);
      const secondaries = getThreeLevelCategoryTree().flatMap((node) => node.secondaries);
      expect(secondaries.length).toBeGreaterThan(0);
      expect(secondaries.every((sec) => sec.graphics.length === 0)).toBe(true);
    });
  });

  it('caches the primary category list after the first load', () => {
    const before = getPrimaryCategories().length;
    mockPrimaryCategories.push({
      id: 'late', label: 'Late', labelEn: 'Late', icon: 'Late', order: 99, secondaryMapping: [],
    });
    expect(getPrimaryCategories()).toHaveLength(before);
  });
});
