// Copyright (c) 2025 Smart Site Team
// Regression tests for P0-1: batch-transform toolbar wiring + composable delegation.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const mockPage: any = {
  batchScale: vi.fn(),
  batchRotate: vi.fn(),
  batchApplyStyle: vi.fn(),
  smartPaste: vi.fn(() => []),
};

vi.mock('@scada-editor/core', () => ({
  usePageStore: () => ({ currentPage: mockPage, selectedGraphicIds: [], tagFlushVersion: 0 }),
  useGraphicStore: () => ({ graphics: [], selectedGraphics: [], selectedGraphicIds: [] }),
  useCurrentPage: () => mockPage,
  useConfigStore: () => ({}),
  i18n: { global: { t: (k: string) => k } },
  GraphicFactory: {},
  PageExportService: {},
  MessageService: {},
  ScadaDataManager: { eventBus: { on: vi.fn(() => vi.fn()) } },
}));

vi.mock('@scada-editor/system', () => ({
  useWsStore: () => ({ tagFlushVersion: 0 }),
}));

vi.mock('../../utils/messageBox', () => ({
  showAlert: vi.fn(),
}));

import { useGraphic } from '../../composables/useGraphic';

describe('useGraphic batch wrappers (P0-1)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('batchScale delegates with origin', () => {
    useGraphic().batchScale(2, 3, { x: 5, y: 5 });
    expect(mockPage.batchScale).toHaveBeenCalledWith(2, 3, { x: 5, y: 5 });
  });

  it('batchRotate delegates degrees', () => {
    useGraphic().batchRotate(90);
    expect(mockPage.batchRotate).toHaveBeenCalledWith(90, undefined);
  });

  it('smartPaste delegates direction spacing count', () => {
    useGraphic().smartPaste('vertical', 30, 2);
    expect(mockPage.smartPaste).toHaveBeenCalledWith({ direction: 'vertical', spacing: 30, count: 2 });
  });
});

describe('Toolbar batch buttons (P0-1)', () => {
  const source = readFileSync(resolve(__dirname, '../../graphic-editing/toolbox/Toolbar.vue'), 'utf8');

  it('renders a batch-transform section with three actions', () => {
    expect(source).toContain("t('toolbar.batchTransform')");
    expect(source.match(/class="batch-btn"/g)).toHaveLength(3);
  });

  it('wires scale, rotate and smart-paste handlers', () => {
    expect(source).toContain('@click="onBatchScale"');
    expect(source).toContain('@click="onBatchRotate"');
    expect(source).toContain('@click="onSmartPaste"');
    expect(source).toContain('batchScale(2, 2)');
    expect(source).toContain('batchRotate(90)');
    expect(source).toContain("smartPaste('horizontal', 20, 1)");
  });
});
