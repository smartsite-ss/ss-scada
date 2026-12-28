// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BindingEngine } from '../../../graphic-editing/graphic/base/BindingEngine';
import { BasePage } from '../../../graphic-editing/graphic/base/BasePage';
import { eventBus, Events } from '../../../utils/event/eventBus';
import { BaseGraphic } from '@scada-editor/plugin-sdk';
import type { IGraphicBinding } from '../../../graphic-editing/graphic/base/IGraphicBinding';

function createMockGraphic(id: string, customProps: Record<string, any> = {}) {
  const store: Record<string, any> = { ...customProps };
  const graphic: any = {
    id,
    store,
    getProps: vi.fn((key: string, defaultValue?: any) =>
      key in store ? store[key] : defaultValue,
    ),
    setProps: vi.fn((key: string, value: any) => {
      store[key] = value;
    }),
    onDataChanged: vi.fn(),
  };
  return graphic;
}

function createContext(graphicList: any[]) {
  const map = new Map(graphicList.map((g) => [g.id, g]));
  const context: any = {
    getGraphicById: vi.fn((id: string) => map.get(id)),
    getGraphicsByType: vi.fn(() => []),
    getGroupMembers: vi.fn(() => []),
    emit: vi.fn(),
    on: vi.fn(() => () => {}),
  };
  return context;
}

function buildBinding(overrides: Partial<IGraphicBinding> = {}): IGraphicBinding {
  return {
    sourceId: 'source',
    sourcePath: 'customProps.value',
    targetId: 'target',
    targetPath: 'display',
    ...overrides,
  };
}

describe('BindingEngine P2', () => {
  beforeEach(() => {
    eventBus.clear();
  });

  describe('attach guards', () => {
    it('should do nothing when the graphic has no bindings', () => {
      const target = createMockGraphic('target');
      const engine = new BindingEngine(createContext([target]));

      engine.attach(target);

      expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(0);
      expect(target.setProps).not.toHaveBeenCalled();
    });

    it('should do nothing when getProps throws', () => {
      const target = createMockGraphic('target');
      target.getProps.mockImplementation(() => {
        throw new Error('bad props');
      });
      const engine = new BindingEngine(createContext([target]));

      expect(() => engine.attach(target)).not.toThrow();
      expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(0);
    });

    it('should skip bindings whose source graphic cannot be resolved', () => {
      const target = createMockGraphic('target', {
        bindings: [buildBinding()],
      });
      const engine = new BindingEngine(createContext([target]));

      engine.attach(target);

      expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(0);
      expect(target.setProps).not.toHaveBeenCalled();
    });

    it('should skip applying when target graphic cannot be resolved', () => {
      const source = createMockGraphic('source', { value: 10 });
      const target = createMockGraphic('target', {
        bindings: [buildBinding({ targetId: 'missing' })],
      });
      const engine = new BindingEngine(createContext([source, target]));

      engine.attach(target);

      expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(1);
      expect(target.setProps).not.toHaveBeenCalled();
      expect(target.onDataChanged).not.toHaveBeenCalled();
    });

    it('should treat targetId "self" as an explicit no-op target', () => {
      const source = createMockGraphic('source', { value: 5 });
      const target = createMockGraphic('target', {
        bindings: [buildBinding({ targetId: 'self' })],
      });
      const engine = new BindingEngine(createContext([source, target]));

      engine.attach(target);

      expect(target.setProps).not.toHaveBeenCalled();
      expect(target.onDataChanged).not.toHaveBeenCalled();
    });

    it('should accept sourceId "self" and read values from the same graphic', () => {
      const graphic = createMockGraphic('graphic', { value: 8, display: 0 });
      const binding = buildBinding({ sourceId: 'self', targetId: 'graphic' });
      graphic.store.bindings = [binding];
      const engine = new BindingEngine(createContext([graphic]));

      engine.attach(graphic);

      expect(graphic.setProps).toHaveBeenCalledWith('display', 8);
      expect(graphic.onDataChanged).toHaveBeenCalledWith({
        field: 'display',
        value: 8,
        source: 'graphic',
      });
    });
  });

  describe('initial evaluation and event propagation', () => {
    it('should apply the binding immediately on attach', () => {
      const source = createMockGraphic('source', { value: 12 });
      const target = createMockGraphic('target', {
        bindings: [buildBinding({ transform: 'multiply100' })],
      });
      const engine = new BindingEngine(createContext([source, target]));

      engine.attach(target);

      expect(target.setProps).toHaveBeenCalledWith('display', 1200);
      expect(target.onDataChanged).toHaveBeenCalledTimes(1);
      expect(target.onDataChanged).toHaveBeenCalledWith({
        field: 'display',
        value: 1200,
        source: 'source',
      });
    });

    it('should re-evaluate when GRAPHIC_UPDATED is emitted for the source graphic', () => {
      const source = createMockGraphic('source', { value: 1 });
      const target = createMockGraphic('target', {
        bindings: [buildBinding()],
      });
      const engine = new BindingEngine(createContext([source, target]));

      engine.attach(target);
      target.setProps.mockClear();
      target.onDataChanged.mockClear();

      source.store.value = 42;
      eventBus.emit(Events.GRAPHIC_UPDATED, { graphicId: 'source' } as any);

      expect(target.setProps).toHaveBeenCalledWith('display', 42);
      expect(target.onDataChanged).toHaveBeenCalledWith({
        field: 'display',
        value: 42,
        source: 'source',
      });
    });

    it('should ignore GRAPHIC_UPDATED events from unrelated graphics', () => {
      const source = createMockGraphic('source', { value: 1 });
      const other = createMockGraphic('other', { value: 99 });
      const target = createMockGraphic('target', {
        bindings: [buildBinding()],
      });
      const engine = new BindingEngine(createContext([source, other, target]));

      engine.attach(target);
      target.setProps.mockClear();

      source.store.value = 5;
      eventBus.emit(Events.GRAPHIC_UPDATED, { graphicId: 'other' } as any);

      expect(target.setProps).not.toHaveBeenCalled();
    });

    it('should support multiple bindings on the same graphic', () => {
      const source = createMockGraphic('source', { a: 2, b: 'hello' });
      const target = createMockGraphic('target', {
        bindings: [
          buildBinding({ sourcePath: 'customProps.a', targetPath: 'first' }),
          buildBinding({ sourcePath: 'customProps.b', targetPath: 'second' }),
        ],
      });
      const engine = new BindingEngine(createContext([source, target]));

      engine.attach(target);

      expect(target.setProps).toHaveBeenCalledWith('first', 2);
      expect(target.setProps).toHaveBeenCalledWith('second', 'hello');
      expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(2);
      expect(target.onDataChanged).toHaveBeenCalledTimes(2);
    });

    it('should forward undefined source values without throwing', () => {
      const source = createMockGraphic('source');
      const target = createMockGraphic('target', {
        bindings: [buildBinding()],
      });
      const engine = new BindingEngine(createContext([source, target]));

      engine.attach(target);

      expect(target.setProps).toHaveBeenCalledWith('display', undefined);
      expect(target.onDataChanged).toHaveBeenCalledWith({
        field: 'display',
        value: undefined,
        source: 'source',
      });
    });
  });

  describe('transforms', () => {
    function applyTransform(value: any, transform: any) {
      const source = createMockGraphic('source', { value });
      const target = createMockGraphic('target', {
        bindings: [buildBinding({ transform })],
      });
      const engine = new BindingEngine(createContext([source, target]));
      engine.attach(target);
      return target.setProps.mock.calls[0]?.[1];
    }

    it('should apply numeric and string built-in transforms', () => {
      expect(applyTransform('25', 'multiply100')).toBe(2500);
      expect(applyTransform('50', 'divide100')).toBe(0.5);
      expect(applyTransform('abc', 'uppercase')).toBe('ABC');
      expect(applyTransform('ABC', 'lowercase')).toBe('abc');
      expect(applyTransform(123, 'toString')).toBe('123');
      expect(applyTransform('3.5', 'toNumber')).toBe(3.5);
      expect(applyTransform(0, 'negate')).toBe(true);
      expect(applyTransform('non-empty', 'negate')).toBe(false);
    });

    it('should apply a custom transform function', () => {
      const fn = vi.fn((v: number) => v + 1);
      expect(applyTransform(4, fn)).toBe(5);
      expect(fn).toHaveBeenCalledWith(4);
    });

    it('should keep the raw value for unknown transform names', () => {
      expect(applyTransform('raw', 'does-not-exist')).toBe('raw');
    });

    it('should keep the raw value when no transform is configured', () => {
      expect(applyTransform(7, undefined)).toBe(7);
    });
  });

  describe('conditions', () => {
    function applyCondition(
      sourceValue: any,
      condition: IGraphicBinding['condition'],
    ) {
      const source = createMockGraphic('source', { value: sourceValue });
      const target = createMockGraphic('target', {
        bindings: [buildBinding({ condition })],
      });
      const engine = new BindingEngine(createContext([source, target]));
      engine.attach(target);
      return target.setProps.mock.calls.length > 0;
    }

    it('should allow all bindings when condition is omitted', () => {
      expect(applyCondition(1, undefined)).toBe(true);
    });

    it('should evaluate eq and neq operators', () => {
      expect(applyCondition('auto', { field: 'value', operator: 'eq', value: 'auto' })).toBe(true);
      expect(applyCondition('manual', { field: 'value', operator: 'eq', value: 'auto' })).toBe(false);
      expect(applyCondition('manual', { field: 'value', operator: 'neq', value: 'auto' })).toBe(true);
      expect(applyCondition('auto', { field: 'value', operator: 'neq', value: 'auto' })).toBe(false);
    });

    it('should evaluate numeric comparison operators with coercion', () => {
      expect(applyCondition('10', { field: 'value', operator: 'gt', value: '9' })).toBe(true);
      expect(applyCondition('10', { field: 'value', operator: 'gt', value: 10 })).toBe(false);
      expect(applyCondition('10', { field: 'value', operator: 'lt', value: 11 })).toBe(true);
      expect(applyCondition('10', { field: 'value', operator: 'gte', value: 10 })).toBe(true);
      expect(applyCondition('10', { field: 'value', operator: 'lte', value: 10 })).toBe(true);
    });

    it('should return false for comparisons against non-numeric values', () => {
      expect(applyCondition('abc', { field: 'value', operator: 'gt', value: 1 })).toBe(false);
      expect(applyCondition(undefined, { field: 'value', operator: 'lt', value: 1 })).toBe(false);
    });

    it('should default to true for unknown operators', () => {
      expect(applyCondition('x', { field: 'value', operator: 'contains', value: 'x' })).toBe(true);
    });
  });

  describe('detach and listener lifecycle', () => {
    it('should remove registered GRAPHIC_UPDATED listeners on detach', () => {
      const source = createMockGraphic('source', { value: 1 });
      const target = createMockGraphic('target', {
        bindings: [buildBinding()],
      });
      const engine = new BindingEngine(createContext([source, target]));

      engine.attach(target);
      expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(1);

      engine.detach(target.id);
      expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(0);

      target.setProps.mockClear();
      source.store.value = 2;
      eventBus.emit(Events.GRAPHIC_UPDATED, { graphicId: 'source' } as any);
      expect(target.setProps).not.toHaveBeenCalled();
    });

    it('should not throw when detaching an unknown graphic', () => {
      const engine = new BindingEngine(createContext([]));
      expect(() => engine.detach('missing')).not.toThrow();
    });

    it('should replace previous listeners when attaching the same graphic twice', () => {
      const source = createMockGraphic('source', { value: 1 });
      const target = createMockGraphic('target', {
        bindings: [buildBinding()],
      });
      const engine = new BindingEngine(createContext([source, target]));

      engine.attach(target);
      engine.attach(target);

      expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(1);
      target.setProps.mockClear();
      source.store.value = 3;
      eventBus.emit(Events.GRAPHIC_UPDATED, { graphicId: 'source' } as any);
      expect(target.setProps).toHaveBeenCalledTimes(1);
    });

    it('should remove all binding listeners when detaching a multi-binding graphic', () => {
      const source = createMockGraphic('source', { a: 1, b: 2 });
      const target = createMockGraphic('target', {
        bindings: [
          buildBinding({ sourcePath: 'customProps.a', targetPath: 'first' }),
          buildBinding({ sourcePath: 'customProps.b', targetPath: 'second' }),
        ],
      });
      const engine = new BindingEngine(createContext([source, target]));

      engine.attach(target);
      expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(2);

      engine.detach(target.id);
      expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(0);
    });
  });
});

class BindingTestShape extends BaseGraphic {
  static defaultWidth = 100;
  static defaultHeight = 80;

  constructor(x = 0, y = 0, width = 100, height = 80) {
    super('binding-test-shape', x, y, width, height);
  }

  draw(): void {}
}

function createPage(): BasePage {
  const page = new BasePage();
  page.init({ id: 'binding-page', name: 'Binding Page', width: 1920, height: 1080 });
  return page;
}

describe('BindingEngine integration with BasePage', () => {
  beforeEach(() => {
    eventBus.clear();
  });

  it('should attach bindings on addGraphic and react to updateGraphic events', () => {
    const page = createPage();

    const source = new BindingTestShape(0, 0);
    source.id = 'bind-source';
    source.config.id = 'bind-source';
    source.setProps('value', 3);
    page.addGraphic(source as any);

    const target = new BindingTestShape(0, 100);
    target.id = 'bind-target';
    target.config.id = 'bind-target';
    target.setProps('bindings', [buildBinding({
      sourceId: 'bind-source',
      sourcePath: 'customProps.value',
      targetId: 'bind-target',
      targetPath: 'display',
      transform: 'multiply100',
    })]);
    const dataSpy = vi.spyOn(target, 'onDataChanged');

    page.addGraphic(target as any);

    expect(target.getProps('display')).toBe(300);
    expect(dataSpy).toHaveBeenCalledWith({
      field: 'display',
      value: 300,
      source: 'bind-source',
    });

    page.updateGraphic('bind-source', { properties: { value: 7 } });

    expect(target.getProps('display')).toBe(700);
    expect(dataSpy).toHaveBeenLastCalledWith({
      field: 'display',
      value: 700,
      source: 'bind-source',
    });
  });

  it('should detach binding listeners when the binding graphic is removed', () => {
    const page = createPage();

    const source = new BindingTestShape(0, 0);
    source.id = 'remove-source';
    source.config.id = 'remove-source';
    source.setProps('value', 1);
    page.addGraphic(source as any);

    const baseline = eventBus.getEventCount(Events.GRAPHIC_UPDATED);

    const target = new BindingTestShape(0, 100);
    target.id = 'remove-target';
    target.config.id = 'remove-target';
    target.setProps('bindings', [buildBinding({
      sourceId: 'remove-source',
      sourcePath: 'customProps.value',
      targetId: 'remove-target',
      targetPath: 'display',
    })]);
    page.addGraphic(target as any);

    expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(baseline + 1);

    page.removeGraphic('remove-target');

    expect(eventBus.getEventCount(Events.GRAPHIC_UPDATED)).toBe(baseline);
  });
});
