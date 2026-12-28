// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect } from 'vitest';
import {
  API_REGISTRY,
  API_CATEGORY_LABELS,
  API_CATEGORY_ICONS,
  getApiByCategory,
  getApiGroupedByCategory,
  getApiByEnvironment,
  getApiByName,
  getApiNames,
  getApiCount,
  type ApiCategory,
} from '../../components/script/rules/script-api-registry';
import {
  ALL_EXAMPLES,
  ALL_EXAMPLE_GROUPS,
  getExamplesByCategory,
  getExamplesByDifficulty,
  getExamplesByTag,
  getExampleCount,
  getAllExampleTags,
} from '../../components/script/rules';
import {
  EXAMPLE_CATEGORY_LABELS,
  EXAMPLE_CATEGORY_ICONS,
  type ExampleCategory,
  type TriggerType,
} from '../../components/script/rules/types';

const API_CATEGORIES: ApiCategory[] = ['data', 'graphic', 'alarm', 'page', 'network', 'timer', 'utility'];
const ENVIRONMENTS = ['client', 'server', 'sandbox'] as const;
const EXAMPLE_CATEGORIES: ExampleCategory[] = [
  'data-driven',
  'scheduled-task',
  'event-driven',
  'multi-tag-linking',
  'graphic-operation',
  'alarm-management',
];
const TRIGGER_TYPES: TriggerType[] = ['dataChange', 'schedule', 'event', 'manual', 'expression'];
const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

describe('script API registry rules (P2)', () => {
  it('should expose category labels and icons for every supported category', () => {
    expect(Object.keys(API_CATEGORY_LABELS).sort()).toEqual([...API_CATEGORIES].sort());
    expect(Object.keys(API_CATEGORY_ICONS).sort()).toEqual([...API_CATEGORIES].sort());
    for (const category of API_CATEGORIES) {
      expect(API_CATEGORY_LABELS[category].trim().length).toBeGreaterThan(0);
      expect(API_CATEGORY_ICONS[category].trim().length).toBeGreaterThan(0);
    }
    expect(new Set(Object.values(API_CATEGORY_ICONS)).size).toBe(API_CATEGORIES.length);
  });

  it('should contain a non-empty registry with unique method names', () => {
    expect(API_REGISTRY.length).toBeGreaterThan(0);
    const names = API_REGISTRY.map((api) => api.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('should keep every API entry structurally complete', () => {
    for (const api of API_REGISTRY) {
      expect(api.name.trim().length).toBeGreaterThan(0);
      expect(API_CATEGORIES).toContain(api.category);
      expect(api.signature.trim().length).toBeGreaterThan(0);
      expect(api.summary.trim().length).toBeGreaterThan(0);
      expect(api.description.trim().length).toBeGreaterThan(0);
      expect(api.returns.trim().length).toBeGreaterThan(0);
      expect(api.detail.trim().length).toBeGreaterThan(0);
      expect(api.insertText.trim().length).toBeGreaterThan(0);
      expect(api.sortText.trim().length).toBeGreaterThan(0);
      expect(Array.isArray(api.params)).toBe(true);
      expect(api.availableIn.length).toBeGreaterThan(0);
      for (const env of api.availableIn) {
        expect(ENVIRONMENTS).toContain(env);
      }
      for (const param of api.params) {
        expect(param.name.trim().length).toBeGreaterThan(0);
        expect(param.type.trim().length).toBeGreaterThan(0);
        expect(param.description.trim().length).toBeGreaterThan(0);
        expect(typeof param.required).toBe('boolean');
      }
    }
  });

  it('should filter APIs by category and return an empty list for unknown categories', () => {
    let total = 0;
    for (const category of API_CATEGORIES) {
      const list = getApiByCategory(category);
      expect(list.every((api) => api.category === category)).toBe(true);
      total += list.length;
    }
    expect(total).toBe(API_REGISTRY.length);
    expect(getApiByCategory('unknown' as ApiCategory)).toEqual([]);
  });

  it('should group APIs by their localized category label without losing entries', () => {
    const grouped = getApiGroupedByCategory();
    const groupedTotal = Object.values(grouped).reduce((sum, list) => sum + list.length, 0);
    expect(groupedTotal).toBe(API_REGISTRY.length);

    for (const [key, list] of Object.entries(grouped)) {
      expect(Object.values(API_CATEGORY_LABELS)).toContain(key);
      const category = (Object.keys(API_CATEGORY_LABELS) as ApiCategory[])
        .find((c) => API_CATEGORY_LABELS[c] === key);
      expect(list.every((api) => api.category === category)).toBe(true);
      expect(list.length).toBeGreaterThan(0);
    }
  });

  it('should filter APIs by runtime environment', () => {
    let union = new Set<string>();
    for (const env of ENVIRONMENTS) {
      const list = getApiByEnvironment(env);
      expect(list.every((api) => api.availableIn.includes(env))).toBe(true);
      const counts = list.length;
      const direct = API_REGISTRY.filter((api) => api.availableIn.includes(env));
      expect(counts).toBe(direct.length);
      list.forEach((api) => union.add(api.name));
    }
    expect(union.size).toBeGreaterThan(0);
    expect(getApiByEnvironment('cli' as any)).toEqual([]);
  });

  it('should look up an API by name and return undefined when missing', () => {
    const first = API_REGISTRY[0];
    expect(getApiByName(first.name)).toBe(first);
    expect(getApiByName('__not_registered__')).toBeUndefined();
  });

  it('should report names and total count consistently', () => {
    expect(getApiNames()).toEqual(API_REGISTRY.map((api) => api.name));
    expect(getApiCount()).toBe(API_REGISTRY.length);
  });
});

describe('script examples catalog (P2)', () => {
  it('should expose category labels and icons for every example category', () => {
    expect(Object.keys(EXAMPLE_CATEGORY_LABELS).sort()).toEqual([...EXAMPLE_CATEGORIES].sort());
    expect(Object.keys(EXAMPLE_CATEGORY_ICONS).sort()).toEqual([...EXAMPLE_CATEGORIES].sort());
    for (const category of EXAMPLE_CATEGORIES) {
      expect(EXAMPLE_CATEGORY_LABELS[category].trim().length).toBeGreaterThan(0);
      expect(EXAMPLE_CATEGORY_ICONS[category].trim().length).toBeGreaterThan(0);
    }
  });

  it('should provide at least one example for every category', () => {
    for (const category of EXAMPLE_CATEGORIES) {
      expect(getExamplesByCategory(category).length).toBeGreaterThan(0);
    }
  });

  it('should keep every example structurally complete and uniquely identified', () => {
    expect(ALL_EXAMPLES.length).toBeGreaterThan(0);
    const ids = ALL_EXAMPLES.map((example) => example.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const example of ALL_EXAMPLES) {
      expect(example.id.trim().length).toBeGreaterThan(0);
      expect(example.title.trim().length).toBeGreaterThan(0);
      expect(example.description.trim().length).toBeGreaterThan(0);
      expect(example.code.trim().length).toBeGreaterThan(0);
      expect(EXAMPLE_CATEGORIES).toContain(example.category);
      expect(TRIGGER_TYPES).toContain(example.triggerType);
      expect(DIFFICULTIES).toContain(example.difficulty);
      expect(Array.isArray(example.tags)).toBe(true);
      expect(example.tags.length).toBeGreaterThan(0);
      expect(example.tags.every((tag) => tag.trim().length > 0)).toBe(true);
      if (example.requiredTags) {
        expect(new Set(example.requiredTags).size).toBe(example.requiredTags.length);
      }
    }
  });

  it('should declare the trigger-specific fields required by each trigger type', () => {
    const scheduleExamples = ALL_EXAMPLES.filter((example) => example.triggerType === 'schedule');
    expect(scheduleExamples.length).toBeGreaterThan(0);
    for (const example of scheduleExamples) {
      expect(typeof example.cronExpression).toBe('string');
      expect((example.cronExpression ?? '').trim().split(/\s+/).length).toBeGreaterThanOrEqual(5);
    }

    const eventExamples = ALL_EXAMPLES.filter((example) => example.triggerType === 'event');
    expect(eventExamples.length).toBeGreaterThan(0);
    const namedEventExamples = eventExamples.filter((example) => example.eventName !== undefined);
    expect(namedEventExamples.length).toBeGreaterThan(0);
    for (const example of namedEventExamples) {
      expect(typeof example.eventName).toBe('string');
      expect((example.eventName ?? '').trim().length).toBeGreaterThan(0);
    }
  });

  it('should build example groups that mirror the flat catalog', () => {
    expect(ALL_EXAMPLE_GROUPS).toHaveLength(EXAMPLE_CATEGORIES.length);
    let total = 0;
    for (const group of ALL_EXAMPLE_GROUPS) {
      expect(EXAMPLE_CATEGORIES).toContain(group.category);
      expect(group.label).toBe(EXAMPLE_CATEGORY_LABELS[group.category]);
      expect(group.icon).toBe(EXAMPLE_CATEGORY_ICONS[group.category]);
      expect(group.examples.length).toBeGreaterThan(0);
      expect(group.examples.every((example) => example.category === group.category)).toBe(true);
      expect(group.examples).toEqual(getExamplesByCategory(group.category));
      total += group.examples.length;
    }
    expect(total).toBe(ALL_EXAMPLES.length);
  });

  it('should filter examples by category without overlap', () => {
    const seen = new Set<string>();
    let total = 0;
    for (const category of EXAMPLE_CATEGORIES) {
      for (const example of getExamplesByCategory(category)) {
        expect(seen.has(example.id)).toBe(false);
        seen.add(example.id);
        total++;
      }
    }
    expect(total).toBe(ALL_EXAMPLES.length);
  });

  it('should partition examples by difficulty', () => {
    const easy = getExamplesByDifficulty('easy');
    const medium = getExamplesByDifficulty('medium');
    const hard = getExamplesByDifficulty('hard');
    expect(easy.every((e) => e.difficulty === 'easy')).toBe(true);
    expect(medium.every((e) => e.difficulty === 'medium')).toBe(true);
    expect(hard.every((e) => e.difficulty === 'hard')).toBe(true);
    expect(easy.length + medium.length + hard.length).toBe(ALL_EXAMPLES.length);
  });

  it('should filter examples by tag and return an empty list for unknown tags', () => {
    const tag = ALL_EXAMPLES[0].tags[0];
    const tagged = getExamplesByTag(tag);
    expect(tagged.length).toBeGreaterThan(0);
    expect(tagged.every((example) => example.tags.includes(tag))).toBe(true);
    expect(getExamplesByTag('__missing-tag__')).toEqual([]);
  });

  it('should count examples and collect a sorted unique tag list', () => {
    expect(getExampleCount()).toBe(ALL_EXAMPLES.length);
    const tags = getAllExampleTags();
    expect(tags.length).toBeGreaterThan(0);
    expect(new Set(tags).size).toBe(tags.length);
    expect(tags).toEqual([...tags].sort());

    const union = new Set<string>();
    for (const example of ALL_EXAMPLES) {
      example.tags.forEach((tag) => union.add(tag));
    }
    expect(tags).toEqual(Array.from(union).sort());
  });
});
