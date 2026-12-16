// Copyright (c) 2025 Smart Site Team
// Regression tests for P0-4: editor graphic library respects shared enable/disable state.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = readFileSync(
  resolve(__dirname, '../../graphic-editing/toolbox/GraphicLibrary.vue'),
  'utf8',
);

describe('GraphicLibrary graphic plugin filter (P0-4)', () => {
  it('imports the shared enable/disable helper', () => {
    expect(source).toContain("import { isGraphicPluginEnabled } from '@scada-editor/shared'");
  });

  it('filters registered graphics by enabled state', () => {
    expect(source).toContain('GraphicFactory.getGraphicTypes()');
    expect(source).toContain('.filter((info) => isGraphicPluginEnabled(info.type))');
  });

  it('keeps the built-in naive-button fallback after filtering', () => {
    expect(source).toContain("if (!items.some((item) => item.type === 'naive-button'))");
  });
});
