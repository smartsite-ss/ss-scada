// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { CarouselConfig, CarouselPageInfo } from '../types/CarouselConfig';
import { CarouselManager } from '../CarouselManager';

/** P1 tests for runtime page carousel: lifecycle, timers, wrap-around and cleanup. */

const PAGES: CarouselPageInfo[] = [
  { id: 'p1', name: 'Overview', index: 0 },
  { id: 'p2', name: 'Trends', index: 1 },
  { id: 'p3', name: 'Alarms', index: 2 },
];

const INTERVAL = 1000;

function makeConfig(overrides: Partial<CarouselConfig> = {}): Partial<CarouselConfig> {
  return { interval: INTERVAL, loop: true, ...overrides };
}

describe('CarouselManager', () => {
  let onPageSwitch: ReturnType<typeof vi.fn>;
  let manager: CarouselManager;

  beforeEach(() => {
    vi.useFakeTimers();
    // The manager logs each switch; keep the test output quiet without changing behavior.
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    onPageSwitch = vi.fn();
    manager = new CarouselManager(makeConfig(), onPageSwitch);
  });

  afterEach(() => {
    manager.destroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  // ==================== configuration / state ====================

  it('TC-CAR-001: should merge partial config with defaults and expose the initial state', () => {
    expect(manager.getConfig()).toMatchObject({
      enabled: false,
      interval: INTERVAL,
      pageIds: [],
      loop: true,
      transition: 'fade',
      autoStart: false,
      showSinglePage: false,
    });
    expect(manager.getState()).toEqual({
      isRunning: false,
      isPaused: false,
      currentIndex: 0,
      elapsedTime: 0,
      carouselPages: [],
    });
  });

  it('TC-CAR-002: should build carousel pages from all pages when no ids are configured', () => {
    manager.buildCarouselPages(PAGES);
    expect(manager.getState().carouselPages).toEqual(PAGES);
  });

  it('TC-CAR-003: should filter and order carousel pages by configured pageIds', () => {
    manager = new CarouselManager(makeConfig({ pageIds: ['p3', 'p1', 'missing'] }), onPageSwitch);
    manager.buildCarouselPages(PAGES);
    expect(manager.getState().carouselPages.map((p) => p.id)).toEqual(['p1', 'p3']);
  });

  // ==================== start / stop / pause ====================

  it('TC-CAR-004: should not start when there are no carousel pages', () => {
    manager.start();
    expect(manager.getState().isRunning).toBe(false);
    expect(onPageSwitch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(INTERVAL * 3);
    expect(onPageSwitch).not.toHaveBeenCalled();
  });

  it('TC-CAR-005: should start once, reset state and switch on each timer tick', () => {
    manager.buildCarouselPages(PAGES);
    manager.start();
    expect(manager.getState().isRunning).toBe(true);
    expect(manager.getState().isPaused).toBe(false);
    expect(manager.getState().elapsedTime).toBe(0);

    // Repeated start() must not schedule a second interval
    manager.start();
    vi.advanceTimersByTime(INTERVAL);
    expect(onPageSwitch).toHaveBeenCalledTimes(1);
    expect(onPageSwitch).toHaveBeenCalledWith('p2');

    vi.advanceTimersByTime(INTERVAL * 2);
    expect(onPageSwitch).toHaveBeenCalledTimes(3);
  });

  it('TC-CAR-006: should pause automatic switching and resume from the same page', () => {
    manager.buildCarouselPages(PAGES);
    manager.start();
    manager.pause();
    expect(manager.getState().isPaused).toBe(true);

    vi.advanceTimersByTime(INTERVAL * 2);
    expect(onPageSwitch).not.toHaveBeenCalled();
    expect(manager.getState().currentIndex).toBe(0);

    manager.resume();
    expect(manager.getState().isPaused).toBe(false);
    vi.advanceTimersByTime(INTERVAL);
    expect(onPageSwitch).toHaveBeenCalledTimes(1);
    expect(onPageSwitch).toHaveBeenCalledWith('p2');
  });

  it('TC-CAR-007: should ignore pause/resume while not running, and play as start or resume', () => {
    manager.buildCarouselPages(PAGES);
    manager.pause();
    manager.resume();
    expect(manager.getState().isRunning).toBe(false);
    expect(manager.getState().isPaused).toBe(false);

    manager.play();
    expect(manager.getState().isRunning).toBe(true);
    manager.pause();
    manager.play();
    expect(manager.getState().isRunning).toBe(true);
    expect(manager.getState().isPaused).toBe(false);
  });

  it('TC-CAR-008: should stop, clear timers and reset the state', () => {
    manager.buildCarouselPages(PAGES);
    manager.start();
    vi.advanceTimersByTime(INTERVAL);
    expect(onPageSwitch).toHaveBeenCalledTimes(1);

    manager.stop();
    expect(manager.getState().isRunning).toBe(false);
    expect(manager.getState().isPaused).toBe(false);
    expect(manager.getState().elapsedTime).toBe(0);

    vi.advanceTimersByTime(INTERVAL * 3);
    expect(onPageSwitch).toHaveBeenCalledTimes(1);
  });

  // ==================== navigation and wrap-around ====================

  it('TC-CAR-009: should wrap around with next() and previous() when loop is enabled', () => {
    manager.buildCarouselPages(PAGES);
    expect(manager.getState().currentIndex).toBe(0);

    manager.previous();
    expect(manager.getState().currentIndex).toBe(2);
    expect(onPageSwitch).toHaveBeenLastCalledWith('p3');

    manager.next();
    expect(manager.getState().currentIndex).toBe(0);
    expect(onPageSwitch).toHaveBeenLastCalledWith('p1');

    manager.next();
    manager.next();
    manager.next();
    expect(manager.getState().currentIndex).toBe(0);
  });

  it('TC-CAR-010: should clamp at boundaries and stop at the end when loop is disabled', () => {
    manager = new CarouselManager(makeConfig({ loop: false }), onPageSwitch);
    manager.buildCarouselPages(PAGES);

    // previous() clamps to index 0 but still notifies the current page
    manager.previous();
    expect(manager.getState().currentIndex).toBe(0);
    expect(onPageSwitch).toHaveBeenLastCalledWith('p1');

    manager.goTo(2);
    expect(onPageSwitch).toHaveBeenLastCalledWith('p3');
    manager.next();
    expect(manager.getState().isRunning).toBe(false);
    expect(onPageSwitch).toHaveBeenCalledTimes(2);
  });

  it('TC-CAR-011: should jump only to valid indices with goTo()', () => {
    manager.buildCarouselPages(PAGES);
    manager.goTo(1);
    expect(manager.getState().currentIndex).toBe(1);
    expect(onPageSwitch).toHaveBeenLastCalledWith('p2');

    manager.goTo(-1);
    manager.goTo(3);
    expect(manager.getState().currentIndex).toBe(1);
    expect(onPageSwitch).toHaveBeenCalledTimes(1);
  });

  it('TC-CAR-012: should handle navigation with an empty page list without throwing', () => {
    expect(() => {
      manager.next();
      manager.previous();
      manager.goTo(0);
    }).not.toThrow();
    expect(onPageSwitch).not.toHaveBeenCalled();
  });

  // ==================== config updates ====================

  it('TC-CAR-013: should stop when disabled and start when enabled through updateConfig', () => {
    manager.buildCarouselPages(PAGES);
    manager = new CarouselManager(makeConfig({ enabled: true }), onPageSwitch);
    manager.buildCarouselPages(PAGES);
    manager.start();
    expect(manager.getState().isRunning).toBe(true);

    manager.updateConfig({ enabled: false });
    expect(manager.getState().isRunning).toBe(false);
    vi.advanceTimersByTime(INTERVAL * 2);
    expect(onPageSwitch).not.toHaveBeenCalled();

    manager.updateConfig({ enabled: true });
    expect(manager.getState().isRunning).toBe(true);
    vi.advanceTimersByTime(INTERVAL);
    expect(onPageSwitch).toHaveBeenCalledTimes(1);
  });

  it('TC-CAR-014: should not auto-start with a single page unless showSinglePage is set', () => {
    manager = new CarouselManager(makeConfig({ enabled: true }), onPageSwitch);
    manager.buildCarouselPages([PAGES[0]]);
    manager.updateConfig({ enabled: true });
    expect(manager.getState().isRunning).toBe(false);

    manager.updateConfig({ showSinglePage: true });
    expect(manager.getState().isRunning).toBe(true);
  });

  it('TC-CAR-015: should restart the timer with a new interval after updateConfig', () => {
    manager.buildCarouselPages(PAGES);
    manager.start();

    vi.advanceTimersByTime(INTERVAL - 1);
    manager.updateConfig({ interval: 500 });
    expect(manager.getState().elapsedTime).toBe(0);
    expect(onPageSwitch).not.toHaveBeenCalled();

    vi.advanceTimersByTime(499);
    expect(onPageSwitch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onPageSwitch).toHaveBeenCalledTimes(1);
    expect(onPageSwitch).toHaveBeenCalledWith('p2');
  });

  // ==================== destroy ====================

  it('TC-CAR-016: destroy() should stop switching and leave the manager inert', () => {
    manager.buildCarouselPages(PAGES);
    manager.start();
    manager.destroy();

    expect(manager.getState().isRunning).toBe(false);
    vi.advanceTimersByTime(INTERVAL * 3);
    expect(onPageSwitch).not.toHaveBeenCalled();
    expect(() => manager.next()).not.toThrow();
  });
});
