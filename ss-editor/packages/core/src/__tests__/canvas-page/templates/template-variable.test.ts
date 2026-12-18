// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WidgetTemplateVariable } from '../../../canvas-page/templates/widget-template.types';
import { applyVariables, extractPlaceholders, resolveText } from '../../../canvas-page/templates/template-variable';
import { normalizeTemplateGraphics } from '../../../canvas-page/templates/template-graphic-normalizer';

const TITLE_VARIABLE: WidgetTemplateVariable = {
  key: 'title',
  label: 'Title',
  type: 'text',
  defaultValue: 'Default title',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('template-variable: extractPlaceholders', () => {
  it('extracts unique placeholder keys and trims inner whitespace', () => {
    const keys = extractPlaceholders('{{title}} / {{ value }} / {{title}} / {{config.title}} / {{a-b}}');
    expect(keys, 'duplicate keys must be removed while preserving order').toEqual([
      'title',
      'value',
      'config.title',
      'a-b',
    ]);
  });

  it('returns an empty array when no placeholder is present', () => {
    expect(extractPlaceholders('plain ${expression} text'), 'dollar expressions are not template placeholders').toEqual([]);
  });

  it('ignores malformed placeholders', () => {
    expect(extractPlaceholders('{{ }} {{a b}} {single} {{ok}}'), 'only well-formed keys should be returned').toEqual(['ok']);
  });
});

describe('template-variable: resolveText', () => {
  it('replaces every placeholder occurrence with string or numeric values', () => {
    const result = resolveText('{{title}}: {{count}} / {{title}}', { title: 'Pump', count: 0 });
    expect(result, 'repeated keys and numeric zero must be resolved').toBe('Pump: 0 / Pump');
  });

  it('resolves dotted keys as literal map keys', () => {
    const result = resolveText('{{config.title}}', { 'config.title': 'Dotted' });
    expect(result, 'dotted keys should match the exact map entry').toBe('Dotted');
  });

  it('replaces missing values with an empty string', () => {
    expect(resolveText('before {{missing}} after', {}), 'missing key should be removed').toBe('before  after');
  });

  it('passes non-string input through unchanged', () => {
    expect(resolveText(42 as unknown as string, {}), 'runtime guard should preserve non-string input').toBe(42);
  });
});

describe('template-variable: applyVariables / deepResolve', () => {
  it('deep-resolves placeholders in nested objects and arrays', () => {
    const graphics = [
      {
        props: {
          text: '{{title}}',
          nested: [{ label: '{{title}}-{{suffix}}' }, { untouched: 7 }],
        },
      },
    ];
    const result = applyVariables(graphics, [TITLE_VARIABLE], { title: 'Boiler' });
    expect(result[0].props.text, 'top-level string should be resolved').toBe('Boiler');
    expect(result[0].props.nested[0].label, 'nested array string should be resolved').toBe('Boiler-');
    expect(result[0].props.nested[1].untouched, 'numeric values must be preserved').toBe(7);
  });

  it('uses defaults when values are missing and overrides when provided', () => {
    const graphics = [{ props: { text: '{{title}}{{suffix}}' } }];
    const variables: WidgetTemplateVariable[] = [
      TITLE_VARIABLE,
      { key: 'suffix', label: 'Suffix', type: 'text', defaultValue: 'unit' },
    ];
    const defaults = applyVariables(graphics, variables, {});
    expect(defaults[0].props.text, 'missing value should fall back to the variable default').toBe('Default titleunit');

    const overridden = applyVariables(graphics, variables, { title: 'Tank', suffix: 0 });
    expect(overridden[0].props.text, 'provided values should win over defaults').toBe('Tank0');
  });

  it('does not mutate the input graphics', () => {
    const graphics = [{ props: { text: '{{title}}' } }];
    const result = applyVariables(graphics, [TITLE_VARIABLE], { title: 'New' });
    expect(graphics[0].props.text, 'source object must stay untouched').toBe('{{title}}');
    expect(result, 'result should be a different object').not.toBe(graphics);
  });

  it('leaves strings without placeholders untouched', () => {
    const result = applyVariables([{ props: { text: 'static', url: '${tag}' } }], [], {});
    expect(result[0].props, 'non-placeholder strings must be preserved').toEqual({ text: 'static', url: '${tag}' });
  });
});

describe('template-variable: applyVariables / setByPath', () => {
  it('injects a variable into a precise numeric array path', () => {
    const graphics = [{ props: { text: '{{title}}' } }];
    const variable: WidgetTemplateVariable = { ...TITLE_VARIABLE, targetPath: '0.props.text' };
    const result = applyVariables(graphics, [variable], { title: 'Injected' });
    expect(result[0].props.text, 'targetPath should override default placeholder replacement').toBe('Injected');
  });

  it('injects into a nested dotted target path', () => {
    const graphics = [{ config: { style: { fill: '' } } }];
    const variable: WidgetTemplateVariable = {
      key: 'color',
      label: 'Color',
      type: 'color',
      defaultValue: '#ff0000',
      targetPath: '0.config.style.fill',
    };
    const result = applyVariables(graphics, [variable], {});
    expect(result[0].config.style.fill, 'default value should be injected into the nested path').toBe('#ff0000');
  });

  it('ignores an unreachable target path without throwing', () => {
    const graphics = [{ props: { text: '{{title}}' } }];
    const variable: WidgetTemplateVariable = { ...TITLE_VARIABLE, targetPath: 'graphics[0].props.text' };
    expect(() => applyVariables(graphics, [variable], { title: 'Safe' }), 'unreachable path should not throw').not.toThrow();
    const result = applyVariables(graphics, [variable], { title: 'Safe' });
    expect(result[0].props.text, 'default replacement remains when path cannot be traversed').toBe('Safe');
  });
});

describe('template-graphic-normalizer: type mapping', () => {
  it('maps rect to shape and text to label', () => {
    const result = normalizeTemplateGraphics([
      { id: 'rect-1', type: 'rect' },
      { id: 'text-1', type: 'text' },
    ]);
    expect(result[0].type, 'rect should map to shape').toBe('shape');
    expect(result[1].type, 'text should map to label').toBe('label');
  });

  it('preserves registered types such as button, image and custom gauges', () => {
    const result = normalizeTemplateGraphics([
      { id: 'btn', type: 'button' },
      { id: 'img', type: 'image' },
      { id: 'gauge', type: 'gauge' },
    ]);
    expect(result.map((g) => g.type), 'unknown types must be kept as-is').toEqual(['button', 'image', 'gauge']);
  });

  it('passes already normalized graphics through by identity', () => {
    const normalized = { id: 'n1', type: 'shape', config: { id: 'n1' } };
    const result = normalizeTemplateGraphics([normalized]);
    expect(result[0], 'normalized graphics should not be rebuilt').toBe(normalized);
  });

  it('generates an id and stable version for flat graphics without an id', () => {
    const result = normalizeTemplateGraphics([{ type: 'rect', name: 'Box' }]);
    expect(result[0].id, 'generated id should carry the mapped type').toMatch(/^shape-\d+-[a-z0-9]+$/);
    expect(result[0].version, 'version should be pinned').toBe('1.0');
  });
});

describe('template-graphic-normalizer: geometry and style key mapping', () => {
  it('maps common flat style keys to normalized style keys', () => {
    const result = normalizeTemplateGraphics([{
      id: 'rect-style',
      type: 'rect',
      fill: '#123456',
      fillOpacity: 0.4,
      stroke: '#abcdef',
      strokeWidth: 3,
      strokeStyle: 'dashed',
      cornerRadius: 8,
      opacity: 0.9,
    }]);
    expect(result[0].config.style, 'style keys should be translated').toEqual({
      backgroundColor: '#123456',
      fillOpacity: 0.4,
      borderColor: '#abcdef',
      borderWidth: 3,
      borderStyle: 'dashed',
      borderRadius: 8,
      opacity: 0.9,
    });
  });

  it('maps typography style keys without changing their names', () => {
    const result = normalizeTemplateGraphics([{
      id: 'text-style',
      type: 'text',
      fontSize: 18,
      fontFamily: 'Arial',
      fontStyle: 'italic',
      fontWeight: 'bold',
      textAlign: 'center',
      lineHeight: 1.4,
      letterSpacing: 2,
      shadowBlur: 4,
      shadowColor: '#000',
      shadowOffsetX: 1,
      shadowOffsetY: 2,
    }]);
    const style = result[0].config.style;
    expect(style.fontSize, 'fontSize mapping').toBe(18);
    expect(style.fontFamily, 'fontFamily mapping').toBe('Arial');
    expect(result[0].config.customProps.textAlign, 'label customProps should carry textAlign').toBe('center');
    expect(style.lineHeight, 'lineHeight mapping').toBe(1.4);
    expect(style.shadowOffsetX, 'shadowOffsetX mapping').toBe(1);
    expect(style.shadowColor, 'shadowColor mapping').toBe('#000');
  });

  it('uses x/y/width/height with left/top fallbacks and defaults', () => {
    const result = normalizeTemplateGraphics([
      { id: 'pos-a', type: 'rect', left: 12, top: 34, width: 50, height: 60 },
      { id: 'pos-b', type: 'rect' },
    ]);
    expect(result[0].config.geometry, 'left/top should be used as fallbacks').toMatchObject({ x: 12, y: 34, width: 50, height: 60, rotation: 0, scale: 1 });
    expect(result[1].config.geometry, 'missing geometry should use defaults').toMatchObject({ x: 0, y: 0, width: 100, height: 100 });
  });

  it('normalizes gradient fills and stroke none', () => {
    const gradient = { type: 'gradient', colors: ['#111111', '#222222'] };
    const result = normalizeTemplateGraphics([
      { id: 'grad', type: 'rect', fill: gradient },
      { id: 'nostroke', type: 'rect', stroke: 'none' },
    ]);
    expect(result[0].config.style.backgroundColor, 'gradient start color should become background').toBe('#111111');
    expect(result[0].config.style.gradient, 'gradient definition should be preserved').toEqual(gradient);
    expect(result[0].config.customProps.fillColor, 'gradient shape fallback fill color').toBe('#808080');
    expect(result[1].config.style.borderColor, 'stroke none should be transparent').toBe('transparent');
    expect(result[1].config.style.borderWidth, 'stroke none should use zero border width').toBe(0);
  });
});

describe('template-graphic-normalizer: customProps per type', () => {
  it('builds shape customProps from flat fields', () => {
    const result = normalizeTemplateGraphics([{
      id: 's1',
      type: 'rect',
      shapeType: 'ellipse',
      fill: '#00ff00',
      cornerRadius: 6,
    }]);
    expect(result[0].config.customProps, 'shape custom props').toMatchObject({
      shapeType: 'ellipse',
      fillColor: '#00ff00',
      fillOpacity: 1,
      borderStyle: 'solid',
      borderRadius: 6,
    });
  });

  it('builds label custom props from text and typography fields', () => {
    const result = normalizeTemplateGraphics([{
      id: 'label-1',
      type: 'text',
      text: 'Motor {{title}}',
      fontWeight: 'bold',
      textAlign: 'center',
    }]);
    expect(result[0].config.customProps, 'label custom props').toMatchObject({
      text: 'Motor {{title}}',
      fontSize: 14,
      fontColor: '#000000',
      fontWeight: 'bold',
      textAlign: 'center',
      lineHeight: 1.5,
      backgroundColor: 'transparent',
    });
    expect(result[0].config.name, 'label name should fall back to text').toBe('Motor {{title}}');
  });

  it('builds button, image and input custom props', () => {
    const result = normalizeTemplateGraphics([
      { id: 'b1', type: 'button', text: 'Run' },
      { id: 'i1', type: 'image', src: '/logo.png', opacity: 0.5 },
      { id: 'n1', type: 'input', placeholder: 'Enter value' },
    ]);
    expect(result[0].config.customProps.text, 'button text').toBe('Run');
    expect(result[0].config.customProps.backgroundColor, 'button default background').toBe('#2196f3');
    expect(result[1].config.customProps.imageFit, 'image default fit').toBe('contain');
    expect(result[1].config.style.opacity, 'image opacity is mapped into style').toBe(0.5);
    expect(result[2].config.customProps.placeholder, 'input placeholder').toBe('Enter value');
  });

  it('passes through unrecognized custom properties for unknown types', () => {
    const result = normalizeTemplateGraphics([{ id: 'g1', type: 'gauge', unit: 'rpm', minValue: 0 }]);
    expect(result[0].config.customProps, 'extra fields should survive normalization').toEqual({ unit: 'rpm', minValue: 0 });
  });

  it('normalizes common flags and grouping metadata', () => {
    const result = normalizeTemplateGraphics([{
      id: 'g1',
      type: 'rect',
      left: 5,
      top: 6,
      locked: true,
      visible: false,
      disabled: true,
      zIndex: 9,
      groupId: 'group-1',
    }]);
    expect(result[0].config.geometry, 'left/top fallback').toMatchObject({ x: 5, y: 6 });
    expect(result[0].config, 'flags should be carried over').toMatchObject({
      locked: true,
      visible: false,
      disabled: true,
      zIndex: 9,
      groupId: 'group-1',
    });
  });
});
