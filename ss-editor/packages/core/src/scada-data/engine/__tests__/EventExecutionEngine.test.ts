// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { IGraphic, EventContext } from '@scada-editor/plugin-sdk';
import { EventExecutionEngine, type ActionExecutor } from '../EventExecutionEngine';

/**
 * P1 tests for the event interaction engine.
 * Covers condition evaluation, action dispatch, listener registration /
 * lifecycle triggering, debounced high-frequency events and error boundaries.
 */

type ExecutorSpies = Record<keyof ActionExecutor, ReturnType<typeof vi.fn>>;

function createSpies(): ExecutorSpies {
  return {
    executeScript: vi.fn(),
    callApi: vi.fn(),
    executeBuiltinScript: vi.fn(),
    showGraphic: vi.fn(),
    hideGraphic: vi.fn(),
    changeProperty: vi.fn(),
    navigateTo: vi.fn(),
    showAlert: vi.fn(),
  };
}

function makeGraphic(overrides: Record<string, any> = {}): IGraphic {
  return {
    id: 'graphic-1',
    type: 'rect',
    config: { customProps: { level: 5, name: 'pump' } },
    dataSource: 'ds-1',
    ...overrides,
  } as unknown as IGraphic;
}

function makeContext(overrides: Record<string, any> = {}): EventContext {
  return {
    graphic: { id: 'graphic-1', type: 'rect', config: {}, customProps: {} },
    event: { type: 'click', timestamp: 1000, payload: {} },
    graphics: [],
    dataSource: undefined,
    ...overrides,
  } as unknown as EventContext;
}

function withConditionContext(): EventContext {
  return makeContext({
    graphic: { id: 'g1', type: 'rect', config: {}, customProps: { level: 5, name: 'pump' } },
    value: 10,
    flag: true,
  } as Record<string, any>);
}

describe('EventExecutionEngine', () => {
  let engine: EventExecutionEngine;
  let exec: ExecutorSpies;

  beforeEach(() => {
    vi.useFakeTimers();
    engine = EventExecutionEngine.getInstance();
    exec = createSpies();
    engine.setExecutor(exec);
    engine.setDebug(false);
  });

  afterEach(() => {
    engine.setDebug(false);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  // ==================== singleton / executor injection ====================

  it('TC-EVE-001: getInstance should return the same singleton instance', () => {
    expect(EventExecutionEngine.getInstance()).toBe(engine);
  });

  it('TC-EVE-002: setExecutor should merge a partial executor over the no-op defaults', () => {
    engine.setExecutor({ showGraphic: exec.showGraphic });
    expect(() =>
      engine.executeActions(
        [{ id: 'api-1', actionType: 'api', target: '/api/x', value: 1 }] as any,
        makeContext(),
      ),
    ).not.toThrow();
    engine.executeActions(
      [{ id: 'show-1', actionType: 'show', target: 'g2' }] as any,
      makeContext(),
    );
    expect(exec.showGraphic).toHaveBeenCalledWith('g2');
  });

  // ==================== condition evaluation ====================

  describe('evaluateConditions', () => {
    it('TC-EVE-010: should treat empty or missing conditions as satisfied', () => {
      const ctx = withConditionContext();
      expect(engine.evaluateConditions([], ctx)).toBe(true);
      expect(engine.evaluateConditions(undefined as any, ctx)).toBe(true);
    });

    it('TC-EVE-011: should support equal and notEqual operators (strict comparison)', () => {
      const ctx = withConditionContext();
      expect(engine.evaluateConditions([{ field: 'value', operator: 'equal', value: 10 }] as any, ctx)).toBe(true);
      expect(engine.evaluateConditions([{ field: 'value', operator: 'equal', value: '10' }] as any, ctx)).toBe(false);
      expect(engine.evaluateConditions([{ field: 'value', operator: 'notEqual', value: 11 }] as any, ctx)).toBe(true);
      expect(engine.evaluateConditions([{ field: 'value', operator: 'notEqual', value: 10 }] as any, ctx)).toBe(false);
    });

    it('TC-EVE-012: should coerce to number for numeric comparison operators', () => {
      const ctx = withConditionContext();
      expect(engine.evaluateConditions([{ field: 'value', operator: 'greaterThan', value: '5' }] as any, ctx)).toBe(true);
      expect(engine.evaluateConditions([{ field: 'value', operator: 'lessThan', value: 20 }] as any, ctx)).toBe(true);
      expect(engine.evaluateConditions([{ field: 'value', operator: 'greaterThanOrEqual', value: 10 }] as any, ctx)).toBe(true);
      expect(engine.evaluateConditions([{ field: 'value', operator: 'lessThanOrEqual', value: 9 }] as any, ctx)).toBe(false);
    });

    it('TC-EVE-013: should support contains and notContains with string coercion', () => {
      const ctx = withConditionContext();
      expect(
        engine.evaluateConditions(
          [{ field: 'graphic.customProps.name', operator: 'contains', value: 'pump' }] as any,
          ctx,
        ),
      ).toBe(true);
      expect(
        engine.evaluateConditions(
          [{ field: 'graphic.customProps.name', operator: 'contains', value: 'valve' }] as any,
          ctx,
        ),
      ).toBe(false);
      expect(
        engine.evaluateConditions(
          [{ field: 'graphic.customProps.name', operator: 'notContains', value: 'valve' }] as any,
          ctx,
        ),
      ).toBe(true);
    });

    it('TC-EVE-014: should read nested fields and return false for a missing path', () => {
      const ctx = withConditionContext();
      expect(
        engine.evaluateConditions(
          [{ field: 'graphic.customProps.level', operator: 'equal', value: 5 }] as any,
          ctx,
        ),
      ).toBe(true);
      // Traversal through an undefined branch yields undefined instead of throwing
      expect(
        engine.evaluateConditions(
          [{ field: 'graphic.missing.deep', operator: 'equal', value: 1 }] as any,
          ctx,
        ),
      ).toBe(false);
      expect(
        engine.evaluateConditions(
          [{ field: 'graphic.missing.deep', operator: 'notEqual', value: 1 }] as any,
          ctx,
        ),
      ).toBe(true);
    });

    it('TC-EVE-015: should use AND logic across all conditions', () => {
      const ctx = withConditionContext();
      const conditions = [
        { field: 'value', operator: 'greaterThan', value: 5 },
        { field: 'flag', operator: 'equal', value: true },
        { field: 'graphic.customProps.name', operator: 'equal', value: 'pump' },
      ] as any;
      expect(engine.evaluateConditions(conditions, ctx)).toBe(true);
      expect(
        engine.evaluateConditions(
          [...conditions, { field: 'value', operator: 'equal', value: 99 }] as any,
          ctx,
        ),
      ).toBe(false);
    });

    it('TC-EVE-016: should return false for an unknown operator', () => {
      expect(
        engine.evaluateConditions(
          [{ field: 'value', operator: 'unknown', value: 10 }] as any,
          withConditionContext(),
        ),
      ).toBe(false);
    });
  });

  // ==================== action dispatch ====================

  describe('executeActions', () => {
    it('TC-EVE-020: should dispatch all eight built-in action types with the right arguments', () => {
      const ctx = makeContext();
      const actions = [
        { id: 'a1', actionType: 'customScript', script: 'return 1;' },
        { id: 'a2', actionType: 'api', target: '/api/tag', value: 42 },
        { id: 'a3', actionType: 'script', target: 'setLevel', value: 7 },
        { id: 'a4', actionType: 'show', target: 'g2' },
        { id: 'a5', actionType: 'hide', target: 'g3' },
        { id: 'a6', actionType: 'change', target: 'g4.fill', value: 'red' },
        { id: 'a7', actionType: 'navigate', target: 'page-2' },
        { id: 'a8', actionType: 'alert', value: 'done' },
      ] as any;

      engine.executeActions(actions, ctx);

      expect(exec.executeScript).toHaveBeenCalledWith('return 1;', ctx);
      expect(exec.callApi).toHaveBeenCalledWith('/api/tag', 42, ctx);
      expect(exec.executeBuiltinScript).toHaveBeenCalledWith('setLevel', 7, ctx);
      expect(exec.showGraphic).toHaveBeenCalledWith('g2');
      expect(exec.hideGraphic).toHaveBeenCalledWith('g3');
      expect(exec.changeProperty).toHaveBeenCalledWith('g4.fill', 'red');
      expect(exec.navigateTo).toHaveBeenCalledWith('page-2');
      expect(exec.showAlert).toHaveBeenCalledWith('done');
    });

    it('TC-EVE-021: should skip customScript without a script body', () => {
      engine.executeActions(
        [
          { id: 'empty', actionType: 'customScript' },
          { id: 'valid', actionType: 'customScript', script: 'go();' },
        ] as any,
        makeContext(),
      );
      expect(exec.executeScript).toHaveBeenCalledTimes(1);
      expect(exec.executeScript).toHaveBeenCalledWith('go();', expect.anything());
    });

    it('TC-EVE-022: should ignore an unknown action type without throwing', () => {
      expect(() =>
        engine.executeActions(
          [{ id: 'weird', actionType: 'not-a-real-action', target: 'g' }] as any,
          makeContext(),
        ),
      ).not.toThrow();
      expect(exec.showGraphic).not.toHaveBeenCalled();
      expect(exec.callApi).not.toHaveBeenCalled();
    });

    it('TC-EVE-023: should execute only actions whose conditions are satisfied', () => {
      const ctx = withConditionContext();
      engine.executeActions(
        [
          {
            id: 'skip-me',
            actionType: 'show',
            target: 'skipped',
            conditions: [{ field: 'value', operator: 'equal', value: 999 }],
          },
          {
            id: 'run-me',
            actionType: 'show',
            target: 'executed',
            conditions: [{ field: 'value', operator: 'equal', value: 10 }],
          },
        ] as any,
        ctx,
      );
      expect(exec.showGraphic).toHaveBeenCalledTimes(1);
      expect(exec.showGraphic).toHaveBeenCalledWith('executed');
    });

    it('TC-EVE-024: should support debug logging without changing dispatch behavior', () => {
      const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
      engine.setDebug(true);
      engine.executeActions([{ id: 'd1', actionType: 'show', target: 'g' }] as any, makeContext());
      expect(debugSpy).toHaveBeenCalled();
      expect(exec.showGraphic).toHaveBeenCalledWith('g');

      debugSpy.mockClear();
      engine.setDebug(false);
      engine.executeActions([{ id: 'd2', actionType: 'show', target: 'g' }] as any, makeContext());
      expect(debugSpy).not.toHaveBeenCalled();
    });
  });

  // ==================== async actions and error handling ====================

  describe('async actions and errors', () => {
    it('TC-EVE-030: should not await promise-returning executors', () => {
      let resolvePending: () => void = () => {};
      exec.executeScript.mockImplementationOnce(
        () => new Promise<void>((resolve) => { resolvePending = resolve; }),
      );

      const result = engine.executeActions(
        [
          { id: 'async', actionType: 'customScript', script: 'await x' },
          { id: 'sync', actionType: 'show', target: 'g2' },
        ] as any,
        makeContext(),
      );

      // executeActions is synchronous: the second action runs while the first promise is pending
      expect(result).toBeUndefined();
      expect(exec.executeScript).toHaveBeenCalledTimes(1);
      expect(exec.showGraphic).toHaveBeenCalledWith('g2');
      expect(() => resolvePending()).not.toThrow();
    });

    it('TC-EVE-031: should catch a throwing executor and continue with later actions', () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      exec.showGraphic.mockImplementationOnce(() => { throw new Error('boom'); });

      engine.executeActions(
        [
          { id: 'bad', actionType: 'show', target: 'x' },
          { id: 'good', actionType: 'hide', target: 'y' },
        ] as any,
        makeContext(),
      );

      expect(errorSpy).toHaveBeenCalled();
      expect(exec.hideGraphic).toHaveBeenCalledWith('y');
    });
  });

  // ==================== trigger matching ====================

  describe('trigger matching', () => {
    it('TC-EVE-040: should build the event context from the DOM event and graphic', () => {
      const graphic = makeGraphic({
        events: {
          eventHandlers: {
            click: { actions: [{ id: 'c1', actionType: 'api', target: '/click', value: 1 }] },
          },
        },
      });
      const element = document.createElement('div');
      engine.registerGraphicEvents(graphic, element);

      element.dispatchEvent(new MouseEvent('click', { clientX: 12, clientY: 34 }));

      expect(exec.callApi).toHaveBeenCalledTimes(1);
      const [target, value, context] = exec.callApi.mock.calls[0];
      expect(target).toBe('/click');
      expect(value).toBe(1);
      expect(context.graphic.id).toBe('graphic-1');
      expect(context.graphic.type).toBe('rect');
      expect(context.graphic.customProps).toEqual({ level: 5, name: 'pump' });
      expect(context.dataSource).toBe('ds-1');
      expect(context.event.type).toBe('click');
      expect(context.event.payload.clientX).toBe(12);
      expect(context.event.payload.clientY).toBe(34);
      expect(context.event.payload.target).toBe(element);
      expect(context.graphics).toEqual([]);
    });

    it('TC-EVE-041: should trigger lifecycle events only through triggerLifecycleEvent', () => {
      const graphic = makeGraphic({
        events: {
          eventHandlers: {
            vnodeMounted: { actions: [{ id: 'l1', actionType: 'api', target: '/mounted', value: 1 }] },
          },
        },
      });
      const element = document.createElement('div');
      engine.registerGraphicEvents(graphic, element);

      // Lifecycle event types are never registered as DOM listeners
      element.dispatchEvent(new Event('vnodeMounted'));
      expect(exec.callApi).not.toHaveBeenCalled();

      engine.triggerLifecycleEvent(graphic, 'vnodeMounted');
      expect(exec.callApi).toHaveBeenCalledTimes(1);
      const context = exec.callApi.mock.calls[0][2];
      expect(context.event.type).toBe('vnodeMounted');
      expect(context.event.payload.clientX).toBeUndefined();
    });

    it('TC-EVE-042: should register no listener for events without actions or unknown types', () => {
      const graphic = makeGraphic({
        events: {
          eventHandlers: {
            dblclick: { actions: [] },
            custom: { actions: [{ id: 'x', actionType: 'api', target: '/custom', value: 1 }] },
          },
        },
      });
      const element = document.createElement('div');
      expect(() => engine.registerGraphicEvents(graphic, element)).not.toThrow();

      element.dispatchEvent(new MouseEvent('dblclick'));
      element.dispatchEvent(new Event('custom'));
      expect(exec.callApi).not.toHaveBeenCalled();
    });

    it('TC-EVE-043: should replace old listeners when a graphic is re-registered', () => {
      const graphic = makeGraphic({
        events: { eventHandlers: { click: { actions: [{ id: 'old', actionType: 'api', target: '/old', value: 1 }] } } },
      });
      const oldElement = document.createElement('div');
      const newElement = document.createElement('div');
      engine.registerGraphicEvents(graphic, oldElement);
      oldElement.dispatchEvent(new MouseEvent('click'));
      expect(exec.callApi).toHaveBeenCalledTimes(1);

      const updated = makeGraphic({
        events: { eventHandlers: { click: { actions: [{ id: 'new', actionType: 'api', target: '/new', value: 2 }] } } },
      });
      engine.registerGraphicEvents(updated, newElement);

      oldElement.dispatchEvent(new MouseEvent('click'));
      expect(exec.callApi).toHaveBeenCalledTimes(1);
      newElement.dispatchEvent(new MouseEvent('click'));
      expect(exec.callApi).toHaveBeenCalledTimes(2);
      expect(exec.callApi.mock.calls[1][0]).toBe('/new');
    });

    it('TC-EVE-044: should debounce mouseenter and execute once after the delay', () => {
      const graphic = makeGraphic({
        events: {
          eventHandlers: {
            mouseenter: { actions: [{ id: 'h', actionType: 'api', target: '/hover', value: 1 }] },
          },
        },
      });
      const element = document.createElement('div');
      engine.registerGraphicEvents(graphic, element);

      element.dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(100);
      element.dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(299);
      expect(exec.callApi).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(exec.callApi).toHaveBeenCalledTimes(1);
    });

    it('TC-EVE-045: should clear pending debounce and listeners on unregister', () => {
      const graphic = makeGraphic({
        events: {
          eventHandlers: {
            mouseleave: { actions: [{ id: 'l', actionType: 'api', target: '/leave', value: 1 }] },
          },
        },
      });
      const element = document.createElement('div');
      engine.registerGraphicEvents(graphic, element);

      element.dispatchEvent(new MouseEvent('mouseleave'));
      engine.unregisterGraphicEvents(graphic.id);
      vi.advanceTimersByTime(500);
      expect(exec.callApi).not.toHaveBeenCalled();

      element.dispatchEvent(new MouseEvent('mouseleave'));
      vi.advanceTimersByTime(500);
      expect(exec.callApi).not.toHaveBeenCalled();
    });

    it('TC-EVE-046: should handle graphics with no event config and unknown graphic ids', () => {
      const element = document.createElement('div');
      expect(() => engine.registerGraphicEvents(makeGraphic(), element)).not.toThrow();
      expect(() => engine.registerGraphicEvents(makeGraphic({ events: null }), element)).not.toThrow();
      expect(() => engine.unregisterGraphicEvents('never-registered')).not.toThrow();
      expect(() => engine.triggerLifecycleEvent(makeGraphic(), 'vnodeBeforeMount')).not.toThrow();
      expect(exec.callApi).not.toHaveBeenCalled();
    });
  });
});
