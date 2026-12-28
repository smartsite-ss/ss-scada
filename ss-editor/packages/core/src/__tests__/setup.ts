// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { createPinia, setActivePinia } from 'pinia';
import { vi, beforeEach } from 'vitest';

// Setup Pinia
beforeEach(() => {
  setActivePinia(createPinia());
});

// Mock global APIs
vi.mock('@scada-editor/core', () => ({
  usePageStore: () => ({
    currentPageScaleFactor: 1,
    selectedGraphicIds: [],
    currentPage: {
      scale: 100,
    },
  }),
  useGraphicStore: () => ({
    sortedGraphics: [],
    selectedGraphics: [],
    selectedGraphicIds: [],
    alignGraphics: vi.fn(),
    distributeGraphics: vi.fn(),
    saveHistory: vi.fn(),
  }),
  displayToLogical: (pos: any) => pos,
  displayRectToLogical: (rect: any) => rect,
  SelectionMode: {
    SINGLE: 'single',
    BOX: 'box',
    ADDITIVE: 'additive',
    SUBTRACTIVE: 'subtractive',
  },
  keyboardService: {
    getCurrentKeyState: () => ({ ctrl: false, shift: false }),
    setContext: vi.fn(),
    registerShortcuts: vi.fn(),
    unregisterContext: vi.fn(),
  },
  eventBus: {
    on: vi.fn(() => vi.fn()),
    offNamespace: vi.fn(),
  },
  Events: {},
  useTheme: () => ({
    themeStyles: {},
  }),
}));

// Preserve the real jsdom document/window so DOM-based suites (SVG, Canvas, ThemeManager,
// keyboard service, i18n) can use documentElement, createElementNS, dispatchEvent,
// performance.now, timers, etc. Only mock APIs that jsdom does not implement.
Object.defineProperty(global.window, 'requestAnimationFrame', {
  value: vi.fn((cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0) as unknown as number),
  writable: true,
});
Object.defineProperty(global.window, 'cancelAnimationFrame', {
  value: vi.fn((id: number) => clearTimeout(id as unknown as ReturnType<typeof setTimeout>)),
  writable: true,
});
Object.defineProperty(global, 'requestAnimationFrame', {
  value: global.window.requestAnimationFrame,
  writable: true,
});
Object.defineProperty(global, 'cancelAnimationFrame', {
  value: global.window.cancelAnimationFrame,
  writable: true,
});

// Mock scroll methods
Object.defineProperty(global, 'scrollTo', {
  value: vi.fn(),
  writable: true,
});
