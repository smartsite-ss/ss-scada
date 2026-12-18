// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResponsiveUtils, type Breakpoint } from '../../utils/canvas/ResponsiveUtils';

// Locate jsdom through vitest's own dependency tree: the workspace does not
// expose jsdom as a direct dependency of the core package.
const nodeRequire = createRequire(import.meta.url);
const { JSDOM } = nodeRequire(
  nodeRequire.resolve('jsdom', { paths: [dirname(nodeRequire.resolve('vitest'))] }),
) as { JSDOM: new (html?: string) => any };

const DEFAULT_BREAKPOINTS: Breakpoint[] = ResponsiveUtils.getAllBreakpoints();

function setViewportWidth(width: number): void {
  Object.defineProperty(dom.window, 'innerWidth', { value: width, configurable: true, writable: true });
}

let dom: InstanceType<typeof JSDOM>;

describe('ResponsiveUtils', () => {
  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body></body></html>');
    setViewportWidth(1024);
    vi.stubGlobal('window', dom.window);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    ResponsiveUtils.registerBreakpoints(DEFAULT_BREAKPOINTS);
  });

  describe('getCurrentBreakpoint boundary values', () => {
    it.each([
      [0, 'xs'],
      [575, 'xs'],
      [576, 'sm'],
      [767, 'sm'],
      [768, 'md'],
      [991, 'md'],
      [992, 'lg'],
      [1199, 'lg'],
      [1200, 'xl'],
      [1399, 'xl'],
      [1400, 'xxl'],
      [3840, 'xxl'],
    ])('maps viewport width %i to breakpoint %s', (width, expected) => {
      setViewportWidth(width);
      expect(ResponsiveUtils.getCurrentBreakpoint(), `unexpected breakpoint at width ${width}`).toBe(expected);
    });

    it('falls back to xxl when no breakpoint matches', () => {
      ResponsiveUtils.registerBreakpoints([{ name: 'narrow', minWidth: 0, maxWidth: 100 }]);
      setViewportWidth(500);
      expect(ResponsiveUtils.getCurrentBreakpoint(), 'out-of-range width should fall back to xxl').toBe('xxl');
    });
  });

  describe('isBreakpoint / Up / Down / Between', () => {
    it('matches the exact active breakpoint', () => {
      setViewportWidth(800);
      expect(ResponsiveUtils.isBreakpoint('md'), 'active breakpoint should match').toBe(true);
      expect(ResponsiveUtils.isBreakpoint('lg'), 'inactive breakpoint should not match').toBe(false);
    });

    it('reports Up from the active breakpoint to larger breakpoints inclusively', () => {
      setViewportWidth(768);
      expect(ResponsiveUtils.isBreakpointUp('xs'), 'xs is below md').toBe(true);
      expect(ResponsiveUtils.isBreakpointUp('md'), 'Up is inclusive').toBe(true);
      expect(ResponsiveUtils.isBreakpointUp('lg'), 'lg is above md').toBe(false);
    });

    it('reports Down from the active breakpoint to smaller breakpoints inclusively', () => {
      setViewportWidth(1000);
      expect(ResponsiveUtils.isBreakpointDown('xl'), 'xl is above lg').toBe(true);
      expect(ResponsiveUtils.isBreakpointDown('lg'), 'Down is inclusive').toBe(true);
      expect(ResponsiveUtils.isBreakpointDown('md'), 'md is below lg').toBe(false);
    });

    it('reports Between with inclusive boundaries', () => {
      setViewportWidth(768);
      expect(ResponsiveUtils.isBreakpointBetween('md', 'lg'), 'lower boundary is inclusive').toBe(true);
      expect(ResponsiveUtils.isBreakpointBetween('sm', 'md'), 'upper boundary is inclusive').toBe(true);
      expect(ResponsiveUtils.isBreakpointBetween('lg', 'xl'), 'md is outside the range').toBe(false);
    });

    it('handles unknown breakpoint names by index lookup', () => {
      setViewportWidth(768);
      expect(ResponsiveUtils.isBreakpointUp('missing'), 'unknown target index is -1').toBe(true);
      expect(ResponsiveUtils.isBreakpointDown('missing'), 'current index is greater than -1').toBe(false);
    });
  });

  describe('breakpoint metadata', () => {
    it('reads min and max widths of known breakpoints', () => {
      expect(ResponsiveUtils.getBreakpointMinWidth('sm'), 'sm min width').toBe(576);
      expect(ResponsiveUtils.getBreakpointMaxWidth('sm'), 'sm max width').toBe(767);
      expect(ResponsiveUtils.getBreakpointMaxWidth('xxl'), 'xxl has no upper bound').toBeUndefined();
    });

    it('returns undefined for unknown breakpoint metadata', () => {
      expect(ResponsiveUtils.getBreakpointMinWidth('missing'), 'unknown min width').toBeUndefined();
      expect(ResponsiveUtils.getBreakpointMaxWidth('missing'), 'unknown max width').toBeUndefined();
    });

    it('returns a defensive copy from getAllBreakpoints', () => {
      const first = ResponsiveUtils.getAllBreakpoints();
      first.pop();
      expect(ResponsiveUtils.getAllBreakpoints(), 'internal breakpoints must not be mutated').toHaveLength(DEFAULT_BREAKPOINTS.length);
    });
  });

  describe('registerBreakpoints', () => {
    it('applies custom breakpoint ranges immediately', () => {
      ResponsiveUtils.registerBreakpoints([
        { name: 'compact', minWidth: 0, maxWidth: 399 },
        { name: 'wide', minWidth: 400 },
      ]);
      setViewportWidth(500);
      expect(ResponsiveUtils.getCurrentBreakpoint(), 'custom wide range should be active').toBe('wide');
      expect(ResponsiveUtils.isBreakpoint('compact'), 'compact range should be inactive').toBe(false);
      expect(ResponsiveUtils.getAllBreakpoints(), 'registered list should be visible').toHaveLength(2);
    });
  });

  describe('onResize', () => {
    it('debounces resize callbacks and fires only once with the last event', () => {
      vi.useFakeTimers();
      const callback = vi.fn();
      const cancel = ResponsiveUtils.onResize(callback, 200);

      dom.window.dispatchEvent(new dom.window.Event('resize'));
      vi.advanceTimersByTime(100);
      dom.window.dispatchEvent(new dom.window.Event('resize'));
      vi.advanceTimersByTime(199);
      expect(callback, 'callback should wait for the full debounce window').not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(callback, 'callback should run exactly once after debounce').toHaveBeenCalledTimes(1);
      cancel();
    });

    it('keeps the default debounce delay of 250ms', () => {
      vi.useFakeTimers();
      const callback = vi.fn();
      const cancel = ResponsiveUtils.onResize(callback);

      dom.window.dispatchEvent(new dom.window.Event('resize'));
      vi.advanceTimersByTime(249);
      expect(callback, 'default delay should still be pending').not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(callback, 'default delay should elapse at 250ms').toHaveBeenCalledTimes(1);
      cancel();
    });

    it('removes the resize listener when the returned canceller is called', () => {
      vi.useFakeTimers();
      const callback = vi.fn();
      const cancel = ResponsiveUtils.onResize(callback, 50);

      cancel();
      dom.window.dispatchEvent(new dom.window.Event('resize'));
      vi.advanceTimersByTime(100);
      expect(callback, 'cancelled listener must not run').not.toHaveBeenCalled();
    });
  });

  describe('throttle', () => {
    it('runs immediately then suppresses calls inside the limit', () => {
      vi.useFakeTimers();
      const callback = vi.fn();
      const throttled = ResponsiveUtils.throttle(callback, 100);

      throttled('first');
      throttled('second');
      vi.advanceTimersByTime(99);
      throttled('third');
      expect(callback, 'only the first call should run inside the limit').toHaveBeenCalledTimes(1);
      expect(callback, 'first argument should be forwarded').toHaveBeenCalledWith('first');

      vi.advanceTimersByTime(1);
      throttled('fourth');
      expect(callback, 'throttle window should reset after the limit').toHaveBeenCalledTimes(2);
      expect(callback, 'later argument should be forwarded').toHaveBeenLastCalledWith('fourth');
    });
  });
});
