// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BasePlugin } from '../src/base/BasePlugin';
import { CssDomPlugin } from '../src/base/CssDomPlugin';
import { SvgDomPlugin } from '../src/base/SvgDomPlugin';
import { DrawContext } from '../src/types/DrawContext';
import type { IPluginManifest } from '../src/types/IPluginManifest';
import type { PluginPropertySchema } from '../src/types/PluginPropertySchema';
import { CssDomTestHarness, PluginTestHarness, SvgDomTestHarness, TestCollector } from '../src/testing';

// The workspace keeps jsdom as a transitive dependency; resolve it through
// vitest so the harness fixtures always use a real DOM implementation.
const nodeRequire = createRequire(import.meta.url);
const { JSDOM } = nodeRequire(
  nodeRequire.resolve('jsdom', { paths: [dirname(nodeRequire.resolve('vitest'))] }),
) as { JSDOM: new (html?: string) => any };

const CANVAS_SIZE = 400;

type CanvasProps = { fill: string };

class CanvasFixturePlugin extends BasePlugin<CanvasProps> {
  renderCalls = 0;

  render(_dc: DrawContext): void {
    this.renderCalls += 1;
  }
}

class ThrowingCanvasFixturePlugin extends BasePlugin<CanvasProps> {
  render(_dc: DrawContext): void {
    throw new Error('fixture render failure');
  }
}

type SvgProps = { label: string; tone: string };

class SvgFixturePlugin extends SvgDomPlugin<SvgProps> {
  constructor(type: string, x?: number, y?: number, w?: number, h?: number) {
    super(type, x, y, w, h);
    this.setDefaultProps({ label: 'default', tone: 'blue' });
  }

  getSvgTemplate(props: SvgProps): string {
    return `<svg xmlns="http://www.w3.org/2000/svg"><rect class="plate" data-tone="${props.tone}" width="200" height="150"></rect><text class="label">${props.label}</text></svg>`;
  }
}

type CssProps = { caption: string; accent: string };

class CssFixturePlugin extends CssDomPlugin<CssProps> {
  constructor(type: string, x?: number, y?: number, w?: number, h?: number) {
    super(type, x, y, w, h);
    this.setDefaultProps({ caption: 'default', accent: 'red' });
  }

  getHtmlTemplate(props: CssProps): string {
    return `<div class="caption" style="color: ${props.accent}; --accent: ${props.accent}">${props.caption}</div>`;
  }
}

const CANVAS_SCHEMA: PluginPropertySchema = {
  fields: [
    { name: 'fill', type: 'color', label: 'Fill', defaultValue: '#000000' },
    { name: 'size', type: 'number', label: 'Size', defaultValue: 10 },
  ],
};

function makeCanvasManifest(overrides: Record<string, any> = {}): IPluginManifest {
  return {
    type: 'fixture-canvas',
    label: 'Fixture Canvas',
    category: 'basic',
    renderBackend: 'canvas2d',
    graphic: CanvasFixturePlugin,
    schema: CANVAS_SCHEMA,
    schemaVersion: 2,
    migrations: [{ from: 1, to: 2, migrate: (props) => ({ ...props, size: props.oldSize ?? 10 }) }],
    __test__: {
      defaultProps: { fill: '#000000', size: 10 },
      propCombinations: [{ fill: '#ffffff' }, { fill: '#123456', size: 20 }],
      migrationTests: [
        { fromVersion: 1, inputProps: { oldSize: 5 }, assertProps: { oldSize: 5, size: 5 } },
      ],
    },
    ...overrides,
  } as unknown as IPluginManifest;
}

describe('plugin-sdk testing fixtures', () => {
  let dom: InstanceType<typeof JSDOM>;
  let imageData: { data: Uint8ClampedArray };
  let fakeContext: { clearRect: ReturnType<typeof vi.fn>; getImageData: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body></body></html>');
    vi.stubGlobal('window', dom.window);
    vi.stubGlobal('document', dom.window.document);
    vi.stubGlobal('HTMLCanvasElement', dom.window.HTMLCanvasElement);

    imageData = { data: new Uint8ClampedArray(CANVAS_SIZE * CANVAS_SIZE * 4) };
    fakeContext = {
      clearRect: vi.fn(),
      getImageData: vi.fn(() => imageData),
    };
    vi.spyOn(dom.window.HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeContext as any);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('PluginTestHarness', () => {
    it('creates a 400x400 canvas plugin with the requested bounds and props', () => {
      const harness = new PluginTestHarness(CanvasFixturePlugin, { fill: '#abcdef' }, {
        x: 5,
        y: 6,
        width: 300,
        height: 200,
      });
      expect(harness.plugin.getPosition(), 'harness should apply x/y bounds').toEqual({ x: 5, y: 6 });
      expect(harness.plugin.getSize(), 'harness should apply width/height bounds').toEqual({ width: 300, height: 200 });
      expect(harness.plugin.pluginProps.fill, 'constructor props should be applied').toBe('#abcdef');
    });

    it('renders through a DrawContext and exposes image data', () => {
      const harness = new PluginTestHarness(CanvasFixturePlugin);
      const data = harness.imageData;
      expect(harness.plugin.renderCalls, 'render should invoke the plugin once').toBe(1);
      expect(fakeContext.clearRect, 'canvas must be cleared before rendering').toHaveBeenCalledWith(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      expect(data, 'imageData getter should expose canvas pixels').toBe(imageData);
    });

    it('asserts an exact pixel color using the RGB channels', () => {
      const harness = new PluginTestHarness(CanvasFixturePlugin);
      const index = (20 * CANVAS_SIZE + 10) * 4;
      imageData.data.set([255, 0, 0, 255], index);
      expect(() => harness.assertPixelColor(10, 20, '#ff0000'), 'matching RGB should pass').not.toThrow();
      expect(() => harness.assertPixelColor(10, 20, '#00ff00'), 'different RGB should throw').toThrow(/expected #00FF00 but got #FF0000/);
    });

    it('updates props and size through the fluent setters', () => {
      const harness = new PluginTestHarness(CanvasFixturePlugin, { fill: '#111111' });
      expect(harness.setProps({ fill: '#222222' }), 'setProps should be chainable').toBe(harness);
      expect(harness.plugin.pluginProps.fill, 'prop should be updated').toBe('#222222');

      expect(harness.setSize(150, 120), 'setSize should be chainable').toBe(harness);
      expect(harness.plugin.getSize(), 'plugin geometry should follow setSize').toEqual({ width: 150, height: 120 });
    });

    it('propagates plugin render failures', () => {
      const harness = new PluginTestHarness(ThrowingCanvasFixturePlugin);
      expect(() => harness.render(), 'harness should not swallow render errors').toThrow('fixture render failure');
    });
  });

  describe('SvgDomTestHarness', () => {
    it('mounts SVG markup and queries rendered elements', () => {
      const harness = new SvgDomTestHarness(SvgFixturePlugin, { label: 'Pump', tone: 'red' });
      expect(harness.querySelector('.plate'), 'rect should be present in the mounted SVG').not.toBeNull();
      expect(harness.getHtml(), 'mounted markup should contain the label').toContain('>Pump</text>');
      expect(() => harness.assertAttribute('.plate', 'data-tone', 'red'), 'matching attribute should pass').not.toThrow();
      harness.destroy();
    });

    it('throws descriptive errors for missing elements or mismatched attributes', () => {
      const harness = new SvgDomTestHarness(SvgFixturePlugin, { label: 'Pump', tone: 'red' });
      expect(() => harness.assertAttribute('.missing', 'data-tone', 'red'), 'missing node should fail').toThrow('Element ".missing" not found');
      expect(() => harness.assertAttribute('.plate', 'data-tone', 'blue'), 'wrong value should fail').toThrow(
        'Attribute "data-tone" on ".plate" expected "blue" but got "red"',
      );
      harness.destroy();
    });

    it('re-renders the SVG when props are updated and clears it on destroy', () => {
      const harness = new SvgDomTestHarness(SvgFixturePlugin, { label: 'Pump', tone: 'red' });
      harness.update({ label: 'Tank', tone: 'green' });
      expect(harness.getHtml(), 'updated label should be rendered').toContain('>Tank</text>');
      expect(harness.querySelector('.label')?.textContent, 'text node should reflect new props').toBe('Tank');

      harness.destroy();
      expect(harness.getHtml(), 'destroy should clear mounted markup').toBe('');
      expect(harness.plugin.getDomElement(), 'plugin should detach its container').toBeNull();
    });
  });

  describe('CssDomTestHarness', () => {
    it('mounts into document.body and reads computed styles and CSS variables', () => {
      const harness = new CssDomTestHarness(CssFixturePlugin, { caption: 'Status', accent: 'red' });
      expect(document.body.querySelectorAll('.ss-plugin-css-dom'), 'container should be attached to body').toHaveLength(1);
      expect(harness.querySelector('.caption'), 'caption element should exist').not.toBeNull();
      expect(harness.getComputedStyle('.caption').color, 'inline color should be computed').toBe('rgb(255, 0, 0)');
      expect(() => harness.assertCssVariable('.caption', '--accent', 'red'), 'matching variable should pass').not.toThrow();
      harness.destroy();
    });

    it('throws descriptive errors for missing nodes or wrong CSS variables', () => {
      const harness = new CssDomTestHarness(CssFixturePlugin, { caption: 'Status', accent: 'red' });
      expect(() => harness.getComputedStyle('.missing'), 'missing node should fail').toThrow('Element ".missing" not found');
      expect(() => harness.assertCssVariable('.caption', '--accent', 'blue'), 'wrong variable should fail').toThrow(
        'CSS variable "--accent" on ".caption" expected "blue" but got "red"',
      );
      harness.destroy();
    });

    it('updates rendered styles and removes the container on destroy', () => {
      const harness = new CssDomTestHarness(CssFixturePlugin, { caption: 'Status', accent: 'red' });
      harness.update({ caption: 'Updated', accent: 'blue' });
      expect(harness.querySelector('.caption')?.textContent, 'caption text should update').toBe('Updated');
      expect(harness.getComputedStyle('.caption').color, 'computed color should update').toBe('rgb(0, 0, 255)');

      harness.destroy();
      expect(document.body.querySelectorAll('.ss-plugin-css-dom'), 'destroy should detach the container').toHaveLength(0);
    });
  });

  describe('TestCollector', () => {
    it('returns a zeroed result when no test definition is attached', () => {
      const result = TestCollector.runForPlugin(makeCanvasManifest({ __test__: undefined }));
      expect(result.passed, 'no checks should pass').toBe(0);
      expect(result.failed, 'no checks should run').toBe(0);
      expect(result.errors, 'no errors should be collected').toEqual([]);
      expect(result.pluginType, 'plugin type should be reported').toBe('fixture-canvas');
    });

    it('counts schema, migration, props and render checks as passed', () => {
      const result = TestCollector.runForPlugin(makeCanvasManifest());
      expect(result.failed, 'valid fixture should have no failures').toBe(0);
      expect(result.passed, 'defaults + migration + props + 2 render combos should pass').toBe(5);
      expect(result.errors, 'error list should stay empty').toEqual([]);
    });

    it('records schema default validation failures', () => {
      const schema: PluginPropertySchema = {
        fields: [{ name: 'fill', type: 'color', label: 'Fill', required: true }],
      };
      const result = TestCollector.runForPlugin(makeCanvasManifest({ schema, __test__: { defaultProps: { fill: '#000000' } } }));
      expect(result.failed, 'missing default should be reported').toBeGreaterThanOrEqual(1);
      expect(result.errors.length, 'at least one error message should be collected').toBeGreaterThan(0);
    });

    it('records migration output mismatches', () => {
      const manifest = makeCanvasManifest();
      manifest.__test__!.migrationTests = [
        { fromVersion: 1, inputProps: { oldSize: 5 }, assertProps: { oldSize: 5, size: 99 } },
      ];
      const result = TestCollector.runForPlugin(manifest);
      expect(result.failed, 'mismatched migration output should fail').toBe(1);
      expect(result.errors[0], 'migration error should mention its version').toContain('v1');
    });

    it('records invalid default props', () => {
      const schema: PluginPropertySchema = {
        fields: [{ name: 'fill', type: 'color', label: 'Fill', required: true, defaultValue: '#000000' }],
      };
      const result = TestCollector.runForPlugin(makeCanvasManifest({
        schema,
        __test__: { defaultProps: { fill: '' } },
      }));
      expect(result.failed, 'required empty prop should fail validation').toBe(1);
    });

    it('records render failures from prop combinations', () => {
      const result = TestCollector.runForPlugin(makeCanvasManifest({
        graphic: ThrowingCanvasFixturePlugin,
        __test__: { defaultProps: { fill: '#000000' }, propCombinations: [{ fill: '#ffffff' }] },
      }));
      expect(result.failed, 'throwing render should be counted').toBe(1);
      expect(result.errors[0], 'render error should be captured').toContain('fixture render failure');
    });

    it('runs multiple manifests and summarizes totals and per-plugin results', () => {
      const empty = makeCanvasManifest({ type: 'fixture-empty', __test__: undefined });
      const results = TestCollector.runAll([makeCanvasManifest(), empty]);
      expect(results, 'runAll should preserve manifest order').toHaveLength(2);
      const summary = TestCollector.summary(results);
      expect(summary, 'summary should include totals').toContain('Total: 5 | Passed: 5 | Failed: 0');
      expect(summary, 'summary should report coverage').toContain('Coverage: 100.0%');
      expect(summary, 'summary should list each plugin type').toContain('fixture-canvas: 5/5 passed');
      expect(summary, 'empty fixture should be listed too').toContain('fixture-empty: 0/0 passed');
    });
  });
});
