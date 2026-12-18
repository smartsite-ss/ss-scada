// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventExecutionEngine, type ActionExecutor } from '../../scada-data/engine/EventExecutionEngine';

// Shared setup.ts replaces document with a stub whose createElement returns
// undefined. Use a real JSDOM instance for the DOM-facing engine paths.
const nodeRequire = createRequire(import.meta.url);
const { JSDOM } = nodeRequire(
  nodeRequire.resolve('jsdom', { paths: [dirname(nodeRequire.resolve('vitest'))] }),
) as { JSDOM: new (html?: string) => any };

type ExecutorSpies = {
  [K in keyof ActionExecutor]: ReturnType<typeof vi.fn>;
};

function createExecutorSpies(): ExecutorSpies {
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

function makeGraphic(events: Record<string, any>, id = 'dom-graphic'): any {
  return {
    id,
    type: 'rect',
    config: { customProps: { level: 5, name: 'pump' } },
    dataSource: 'ds-dom',
    events: { eventHandlers: events },
  };
}

describe('EventExecutionEngine DOM recovery with real JSDOM', () => {
  let dom: InstanceType<typeof JSDOM>;
  let engine: EventExecutionEngine;
  let exec: ExecutorSpies;

  beforeEach(() => {
    vi.useFakeTimers();
    dom = new JSDOM('<!doctype html><html><body></body></html>');
    const win = dom.window as any;
    // Route the engine's window.setTimeout through the globally faked timer.
    win.setTimeout = (callback: (...args: any[]) => void, ms?: number) => globalThis.setTimeout(callback, ms);
    win.clearTimeout = (timer: any) => globalThis.clearTimeout(timer);
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', win.document);

    engine = EventExecutionEngine.getInstance();
    exec = createExecutorSpies();
    engine.setExecutor(exec as unknown as ActionExecutor);
    engine.setDebug(false);
  });

  afterEach(() => {
    engine.unregisterGraphicEvents('dom-graphic');
    engine.unregisterGraphicEvents('dom-other');
    engine.setDebug(false);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('builds the event context from a real DOM click and the graphic', () => {
    const graphic = makeGraphic({
      click: { actions: [{ id: 'c1', actionType: 'api', target: '/click', value: 1 }] },
    });
    const element = dom.window.document.createElement('div');
    engine.registerGraphicEvents(graphic, element);

    element.dispatchEvent(new dom.window.MouseEvent('click', { clientX: 12, clientY: 34 }));

    expect(exec.callApi, 'DOM click should dispatch exactly once').toHaveBeenCalledTimes(1);
    const [target, value, context] = exec.callApi.mock.calls[0];
    expect(target, 'action target').toBe('/click');
    expect(value, 'action value').toBe(1);
    expect(context.graphic.id, 'graphic id should be copied into context').toBe('dom-graphic');
    expect(context.graphic.type, 'graphic type should be copied into context').toBe('rect');
    expect(context.graphic.customProps, 'custom props should be copied into context').toEqual({ level: 5, name: 'pump' });
    expect(context.dataSource, 'dataSource should come from the graphic').toBe('ds-dom');
    expect(context.event.type, 'event type should be click').toBe('click');
    expect(context.event.payload.clientX, 'clientX should be read from the DOM event').toBe(12);
    expect(context.event.payload.clientY, 'clientY should be read from the DOM event').toBe(34);
    expect(context.event.payload.target, 'event target should be the element').toBe(element);
  });

  it('triggers lifecycle actions only through triggerLifecycleEvent', () => {
    const graphic = makeGraphic({
      vnodeMounted: { actions: [{ id: 'l1', actionType: 'api', target: '/mounted', value: 1 }] },
    });
    const element = dom.window.document.createElement('div');
    engine.registerGraphicEvents(graphic, element);

    element.dispatchEvent(new dom.window.Event('vnodeMounted'));
    expect(exec.callApi, 'lifecycle events are not DOM listeners').not.toHaveBeenCalled();

    engine.triggerLifecycleEvent(graphic, 'vnodeMounted');
    expect(exec.callApi, 'explicit lifecycle trigger should run once').toHaveBeenCalledTimes(1);
    expect(exec.callApi.mock.calls[0][2].event.type, 'lifecycle event type').toBe('vnodeMounted');
    expect(exec.callApi.mock.calls[0][2].event.payload.clientX, 'lifecycle payload has no coordinates').toBeUndefined();
  });

  it('registers no DOM listener for empty actions or unknown event types', () => {
    const graphic = makeGraphic({
      dblclick: { actions: [] },
      custom: { actions: [{ id: 'x', actionType: 'api', target: '/custom', value: 1 }] },
    });
    const element = dom.window.document.createElement('div');
    expect(() => engine.registerGraphicEvents(graphic, element), 'registration should not throw').not.toThrow();

    element.dispatchEvent(new dom.window.MouseEvent('dblclick'));
    element.dispatchEvent(new dom.window.Event('custom'));
    expect(exec.callApi, 'neither event should execute actions').not.toHaveBeenCalled();
  });

  it('replaces old DOM listeners when the same graphic id is re-registered', () => {
    const oldGraphic = makeGraphic({
      click: { actions: [{ id: 'old', actionType: 'api', target: '/old', value: 1 }] },
    });
    const oldElement = dom.window.document.createElement('div');
    const newElement = dom.window.document.createElement('div');
    engine.registerGraphicEvents(oldGraphic, oldElement);
    oldElement.dispatchEvent(new dom.window.MouseEvent('click'));
    expect(exec.callApi, 'initial listener should run').toHaveBeenCalledTimes(1);

    const newGraphic = makeGraphic({
      click: { actions: [{ id: 'new', actionType: 'api', target: '/new', value: 2 }] },
    });
    engine.registerGraphicEvents(newGraphic, newElement);

    oldElement.dispatchEvent(new dom.window.MouseEvent('click'));
    expect(exec.callApi, 'old listener should be removed').toHaveBeenCalledTimes(1);
    newElement.dispatchEvent(new dom.window.MouseEvent('click'));
    expect(exec.callApi, 'new listener should run').toHaveBeenCalledTimes(2);
    expect(exec.callApi.mock.calls[1][0], 'new action target should be used').toBe('/new');
  });

  it('debounces repeated mouseenter events on a real DOM element', () => {
    const graphic = makeGraphic({
      mouseenter: { actions: [{ id: 'h', actionType: 'api', target: '/hover', value: 1 }] },
    });
    const element = dom.window.document.createElement('div');
    engine.registerGraphicEvents(graphic, element);

    element.dispatchEvent(new dom.window.MouseEvent('mouseenter'));
    vi.advanceTimersByTime(100);
    element.dispatchEvent(new dom.window.MouseEvent('mouseenter'));
    vi.advanceTimersByTime(299);
    expect(exec.callApi, 'debounce window should still be open').not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(exec.callApi, 'debounced action should run once').toHaveBeenCalledTimes(1);
  });

  it('clears pending debounce and listeners on unregister', () => {
    const graphic = makeGraphic({
      mouseleave: { actions: [{ id: 'l', actionType: 'api', target: '/leave', value: 1 }] },
    });
    const element = dom.window.document.createElement('div');
    engine.registerGraphicEvents(graphic, element);

    element.dispatchEvent(new dom.window.MouseEvent('mouseleave'));
    engine.unregisterGraphicEvents(graphic.id);
    vi.advanceTimersByTime(500);
    expect(exec.callApi, 'pending debounce should be cancelled').not.toHaveBeenCalled();

    element.dispatchEvent(new dom.window.MouseEvent('mouseleave'));
    vi.advanceTimersByTime(500);
    expect(exec.callApi, 'removed listener should not fire').not.toHaveBeenCalled();
  });
});
