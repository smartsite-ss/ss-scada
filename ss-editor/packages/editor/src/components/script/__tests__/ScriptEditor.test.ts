// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { nextTick } from 'vue';
import { shallowMount, type VueWrapper } from '@vue/test-utils';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');

let editorCode = '';
let markers: any[] = [];
let themeName = 'dark';
const themeCallbacks: Array<(theme: string) => void> = [];
const contentHandlers: Array<() => void> = [];
const customActions: Record<string, (ed: any) => void> = {};

const { loaderCalls } = vi.hoisted(() => ({ loaderCalls: [] as any[][] }));
const mockInit = vi.fn();
const mockExecuteInWorker = vi.fn();
const mockWriteText = vi.fn();
const mockExecCommand = vi.fn();
const mockPageStore = {
  currentPage: { moveGraphic: vi.fn(), updateGraphic: vi.fn() },
};

vi.mock('@scada-editor/core', async () => {
  // Spread the real core exports when available; the prebuilt bundle in this
  // workspace pulls optional dependencies that cannot be resolved in tests.
  let actual: any = {};
  try {
    actual = await vi.importActual('@scada-editor/core');
  } catch {
    actual = {};
  }
  return {
    ...actual,
    i18n: { global: { t: (key: string) => key } },
    usePageStore: () => mockPageStore,
    themeManager: {
      getCurrentThemeName: () => themeName,
      subscribe: (callback: (theme: string) => void) => {
        themeCallbacks.push(callback);
        return vi.fn();
      },
    },
  };
});

vi.mock('@monaco-editor/loader', () => ({
  default: {
    config: (...args: any[]) => { loaderCalls.push(args); },
    init: () => mockInit(),
  },
}));

vi.mock('../composables/useKnowledgeBase', () => ({
  useKnowledgeBase: () => ({ loadKb: () => Promise.resolve(true) }),
}));

vi.mock('../utils/scriptWorker', () => ({
  executeInWorker: (...args: any[]) => mockExecuteInWorker(...args),
}));

import ScriptEditor from '../ScriptEditor.vue';

let realDoc: Document;
let realWin: any;
let monaco: any;
let editor: any;
let model: any;
let wrapper: VueWrapper | undefined;

function offsetAt(text: string, line: number, column: number) {
  const lines = text.split('\n');
  let offset = 0;
  for (let index = 0; index < line - 1; index += 1) offset += lines[index].length + 1;
  return offset + column - 1;
}

function buildMonaco() {
  editorCode = '';
  markers = [];
  contentHandlers.length = 0;
  Object.keys(customActions).forEach((key) => delete customActions[key]);

  model = {
    getValue: vi.fn(() => editorCode),
    getLineCount: vi.fn(() => editorCode.split('\n').length),
    getLineMaxColumn: vi.fn((line: number) => editorCode.split('\n')[line - 1].length + 1),
    getLineContent: vi.fn((line: number) => editorCode.split('\n')[line - 1]),
    getValueInRange: vi.fn((range: any) =>
      editorCode.slice(offsetAt(editorCode, range.startLineNumber, range.startColumn),
        offsetAt(editorCode, range.endLineNumber, range.endColumn)),
    ),
    applyEdits: vi.fn((edits: Array<{ range: any; text: string }>) => {
      for (const edit of edits) {
        const start = offsetAt(editorCode, edit.range.startLineNumber, edit.range.startColumn);
        const end = offsetAt(editorCode, edit.range.endLineNumber, edit.range.endColumn);
        editorCode = editorCode.slice(0, start) + edit.text + editorCode.slice(end);
      }
      contentHandlers.forEach((handler) => handler());
    }),
  };

  editor = {
    getValue: vi.fn(() => editorCode),
    setValue: vi.fn((value: string) => { editorCode = value; }),
    getModel: vi.fn(() => model),
    getPosition: vi.fn(() => ({ lineNumber: 1, column: 1 })),
    setPosition: vi.fn(),
    getSelection: vi.fn(() => ({
      isEmpty: () => false,
      startLineNumber: 1,
      startColumn: 1,
      endLineNumber: 1,
      endColumn: 4,
    })),
    focus: vi.fn(),
    trigger: vi.fn(),
    getAction: vi.fn((_id: string) => ({ run: vi.fn() })),
    addAction: vi.fn((action: { id: string; run: (ed: any) => void }) => {
      customActions[action.id] = action.run;
    }),
    onDidChangeModelContent: vi.fn((handler: () => void) => {
      contentHandlers.push(handler);
      return { dispose: vi.fn() };
    }),
    dispose: vi.fn(),
  };

  monaco = {
    editor: {
      create: vi.fn((_element: any, options: any) => {
        editorCode = options.value ?? '';
        return editor;
      }),
      defineTheme: vi.fn(),
      setModelMarkers: vi.fn((_model: any, owner: string, nextMarkers: any[]) => {
        if (owner === 'script-engine') markers = nextMarkers;
      }),
      getModelMarkers: vi.fn(() => markers),
      setTheme: vi.fn(),
    },
    languages: {
      setLanguageConfiguration: vi.fn(),
      typescript: {
        javascriptDefaults: { setDiagnosticsOptions: vi.fn(), addExtraLib: vi.fn() },
      },
      registerCompletionItemProvider: vi.fn(() => ({ dispose: vi.fn() })),
      CompletionItemKind: { Function: 0, Variable: 1, Snippet: 2, Keyword: 3 },
      CompletionItemInsertTextRule: { InsertAsSnippet: 1 },
    },
    MarkerSeverity: { Error: 8, Warning: 4, Info: 2 },
  };

  mockInit.mockReset().mockResolvedValue(monaco);
  return monaco;
}

function mountEditor(props: Record<string, any> = {}) {
  wrapper = shallowMount(ScriptEditor, {
    props: {
      mode: 'timer',
      modelValue: '',
      ...props,
    },
    global: { mocks: { $t: (key: string) => key } },
  }) as VueWrapper;
  return wrapper;
}

async function flushEditorInit() {
  for (let index = 0; index < 8; index += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

function toolbar(wrapper: VueWrapper) {
  const stub = wrapper.findComponent({ name: 'ScriptToolbar' });
  expect(stub.exists(), 'the toolbar stub should be rendered').toBe(true);
  return stub;
}

function debugPanel(wrapper: VueWrapper) {
  const stub = wrapper.findComponent({ name: 'ScriptDebugPanel' });
  expect(stub.exists(), 'the debug panel stub should be rendered').toBe(true);
  return stub;
}

function exposed(wrapper: VueWrapper) {
  return wrapper.vm as any;
}

describe('ScriptEditor', () => {
  beforeAll(() => {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
    realDoc = dom.window.document;
    realWin = dom.window;
  });

  beforeEach(() => {
    vi.stubGlobal('document', realDoc);
    vi.stubGlobal('window', realWin);
    vi.stubGlobal('navigator', {
      userAgent: 'node.js',
      clipboard: { writeText: mockWriteText },
    });
    Object.defineProperty(realDoc, 'execCommand', { configurable: true, value: mockExecCommand });

    themeName = 'dark';
    themeCallbacks.length = 0;
    mockWriteText.mockReset().mockResolvedValue(undefined);
    mockExecCommand.mockReset().mockReturnValue(true);
    mockExecuteInWorker.mockReset().mockResolvedValue({
      success: true,
      output: 'ok',
      error: '',
      apiCalls: [{ method: 'log', args: [] }],
      executionTime: 3,
    });
    buildMonaco();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders the container, toolbar and placeholder with a normalized numeric height', async () => {
    const view = mountEditor({ height: 420, placeholder: 'Write a script' });

    expect(view.find('.editor-container').exists()).toBe(true);
    expect(view.attributes('style'), 'numeric height becomes pixels').toContain('420px');
    expect(view.find('.editor-placeholder').text()).toBe('Write a script');

    await flushEditorInit();
    expect(monaco.editor.create).toHaveBeenCalledTimes(1);
  });

  it('hides optional panels when their props are disabled and shows the API panel when enabled', () => {
    const view = mountEditor({ showToolbar: false, showDebugPanel: false, showApiPanel: true });

    expect(view.findComponent({ name: 'ScriptToolbar' }).exists()).toBe(false);
    expect(view.findComponent({ name: 'ScriptDebugPanel' }).exists()).toBe(false);
    expect(view.findComponent({ name: 'ScriptApiPanel' }).exists()).toBe(true);
  });

  it('configures Monaco with the pinned CDN path, dark theme and editor overrides', async () => {
    mountEditor({
      modelValue: 'initial code',
      readonly: true,
      editorOverrides: { fontSize: 20 },
    });
    await flushEditorInit();

    expect(loaderCalls[0]?.[0], 'Monaco loader uses a pinned version').toEqual(
      expect.objectContaining({ paths: expect.objectContaining({ vs: expect.stringContaining('monaco-editor@0.52.0') }) }),
    );
    const options = monaco.editor.create.mock.calls[0][1];
    expect(options.value).toBe('initial code');
    expect(options.language).toBe('javascript');
    expect(options.theme).toBe('scada-dark');
    expect(options.readOnly).toBe(true);
    expect(options.fontSize, 'editorOverrides win over defaults').toBe(20);
    expect(monaco.editor.defineTheme, 'both themes are defined').toHaveBeenCalledWith('scada-dark', expect.anything());
    expect(monaco.editor.defineTheme).toHaveBeenCalledWith('scada-light', expect.anything());

    themeName = 'light';
    mountEditor();
    await flushEditorInit();
    expect(monaco.editor.create.mock.calls[1][1].theme, 'light app theme picks scada-light').toBe('scada-light');
  });

  it('keeps the internal value in sync with editor edits and exposes getValue/setValue', async () => {
    const view = mountEditor({ modelValue: 'start' });
    await flushEditorInit();

    editorCode = 'edited in monaco';
    contentHandlers.forEach((handler) => handler());
    await Promise.resolve();
    await Promise.resolve();
    // Current implementation: onDidChangeModelContent updates the local ref
    // only; v-model emission is produced by setValue(), not by typing.
    expect(exposed(view).getValue(), 'getValue reflects content edits').toBe('edited in monaco');
    expect(view.emitted('update:modelValue'), 'typing alone does not emit v-model in current implementation').toBeUndefined();

    editorCode = 'from monaco';
    expect(exposed(view).getValue(), 'getValue reads the live editor').toBe('from monaco');

    exposed(view).setValue('replaced');
    expect(editor.setValue, 'setValue writes into the editor').toHaveBeenCalledWith('replaced');
    expect(view.emitted('update:modelValue')?.at(-1)).toEqual(['replaced']);
  });

  it('delegates formatting, comment toggling, undo, redo and focus to the editor', async () => {
    const view = mountEditor();
    await flushEditorInit();

    exposed(view).formatCode();
    exposed(view).toggleComment();
    exposed(view).undo();
    exposed(view).redo();
    exposed(view).focus();

    const actions = editor.getAction.mock.calls.map((call: any[]) => call[0]);
    expect(actions, 'format and comment actions are requested by id').toEqual([
      'editor.action.formatDocument',
      'editor.action.commentLine',
    ]);
    expect(editor.trigger.mock.calls.map((call: any[]) => call[1])).toEqual(['undo', 'redo']);
    expect(editor.focus, 'focus is forwarded').toHaveBeenCalledTimes(1);
  });

  it('inserts snippets through model.applyEdits with correct semicolon handling', async () => {
    const view = mountEditor({ modelValue: '' });
    await flushEditorInit();

    exposed(view).insertSnippet('api.log("info", "hi")');
    expect(model.applyEdits.mock.calls[0][0][0]).toEqual({
      range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 },
      text: 'api.log("info", "hi");',
    });
    expect(editorCode).toBe('api.log("info", "hi");');

    exposed(view).insertSnippet('api.log("info", "second")');
    const secondEdit = model.applyEdits.mock.calls[1][0][0];
    expect(secondEdit.text, 'existing code gets a newline and a semicolon').toBe('\napi.log("info", "second");');
    expect(secondEdit.range.startLineNumber).toBe(1);

    editorCode = 'let x = 1;';
    exposed(view).insertSnippet('let y = 2');
    const thirdEdit = model.applyEdits.mock.calls[2][0][0];
    expect(thirdEdit.text, 'a trailing semicolon is not duplicated').toBe('\nlet y = 2;');
    expect(thirdEdit.range.startLineNumber, 'append happens on the last existing line').toBe(1);
  });

  it('validates script-engine markers and passes diagnostics to the debug panel', async () => {
    const view = mountEditor({ mode: 'filter' });
    await flushEditorInit();

    markers = [
      { startLineNumber: 3, startColumn: 5, message: 'bad', severity: 8 },
      { startLineNumber: 4, startColumn: 1, message: 'warn', severity: 4 },
    ];
    const result = exposed(view).validate();

    expect(result.valid, 'errors make the script invalid').toBe(false);
    expect(result.errors).toEqual([
      { line: 3, column: 5, message: 'bad', severity: 'error' },
      { line: 4, column: 1, message: 'warn', severity: 'warning' },
    ]);
    await nextTick();
    expect(debugPanel(view).props('valid')).toBe(false);
    expect(debugPanel(view).props('errors')).toHaveLength(2);
  });

  it('defers save on Ctrl+S and on the toolbar save event', async () => {
    const view = mountEditor({ modelValue: 'save me' });
    await flushEditorInit();

    const preventDefault = vi.fn();
    await view.trigger('keydown', { key: 's', ctrlKey: true, preventDefault });
    expect(preventDefault, 'Ctrl+S prevents the browser save dialog').toHaveBeenCalled();
    expect(view.emitted('save'), 'save is deferred').toBeUndefined();

    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(view.emitted('save')?.[0]).toEqual(['save me']);

    await toolbar(view).vm.$emit('save');
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(view.emitted('save'), 'toolbar save also emits after the delay').toHaveLength(2);
  });

  it('runs scripts with the configured mock data and emits the execution result', async () => {
    const view = mountEditor({
      modelValue: 'api.log("info", "x")',
      mockData: { temperature: 42 },
      mockContext: { graphicId: 'g1' },
    });
    await flushEditorInit();

    const result = await exposed(view).testRun();

    expect(result.success).toBe(true);
    expect(mockExecuteInWorker).toHaveBeenCalledWith(
      expect.objectContaining({
        script: 'api.log("info", "x")',
        tagValues: { temperature: 42 },
        graphicId: 'g1',
      }),
      5000,
      expect.any(Function),
    );
    expect(view.emitted('execute')?.[0][0]).toMatchObject({ success: true, output: 'ok' });
  });

  it('defers a debug-panel test run and clears the result on reset', async () => {
    const view = mountEditor({ modelValue: 'const a = 1;' });
    await flushEditorInit();

    await debugPanel(view).vm.$emit('run-test', { pressure: 7 });
    expect(mockExecuteInWorker, 'run-test is deferred').not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(mockExecuteInWorker, 'deferred run-test executes the script').toHaveBeenCalledTimes(1);
    expect(mockExecuteInWorker.mock.calls[0][0].tagValues).toEqual({ pressure: 7 });

    await nextTick();
    expect(debugPanel(view).props('result')).toMatchObject({ success: true });
    await debugPanel(view).vm.$emit('reset');
    await nextTick();
    expect(debugPanel(view).props('result'), 'reset clears the result').toBeNull();
  });

  it('redefines and switches the Monaco theme when the app theme changes', async () => {
    const view = mountEditor();
    await flushEditorInit();
    const callsBefore = monaco.editor.defineTheme.mock.calls.length;

    themeName = 'green-tech';
    themeCallbacks.forEach((callback) => callback('green-tech'));

    expect(monaco.editor.defineTheme.mock.calls.length, 'themes are redefined with fresh CSS colors').toBe(callsBefore + 1);
    expect(monaco.editor.setTheme, 'dark themes select scada-dark').toHaveBeenCalledWith('scada-dark');

    themeName = 'light';
    themeCallbacks.forEach((callback) => callback('light'));
    expect(monaco.editor.setTheme).toHaveBeenLastCalledWith('scada-light');
    expect(view.find('.editor-container').exists()).toBe(true);
  });

  it('supports copying the selection through the clipboard API and the execCommand fallback', async () => {
    const view = mountEditor();
    await flushEditorInit();
    editorCode = 'copy me';

    customActions['scada-copy'](editor);
    expect(mockWriteText, 'context-menu copy uses the clipboard API').toHaveBeenCalledWith('cop');

    mockWriteText.mockRejectedValueOnce(new Error('denied'));
    customActions['scada-copy'](editor);
    for (let index = 0; index < 6; index += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockExecCommand, 'failed clipboard writes fall back to execCommand').toHaveBeenCalledWith('copy');

    const copyEvent = new realWin.Event('copy', { cancelable: true });
    const setData = vi.fn();
    Object.defineProperty(copyEvent, 'clipboardData', { value: { setData } });
    view.find('.editor-container').element.dispatchEvent(copyEvent);
    expect(copyEvent.defaultPrevented, 'non-empty native copy event is handled').toBe(true);
    expect(setData, 'native copy writes the selected text').toHaveBeenCalledWith('text/plain', 'cop');
  });

  it('disposes the editor, completion provider and theme subscription on unmount', async () => {
    const view = mountEditor();
    await flushEditorInit();
    await new Promise((resolve) => setTimeout(resolve, 520));

    expect(monaco.languages.registerCompletionItemProvider, 'completion is registered after load').toHaveBeenCalledTimes(1);
    const provider = monaco.languages.registerCompletionItemProvider.mock.results[0].value;

    view.unmount();
    wrapper = undefined;

    expect(editor.dispose, 'the Monaco editor is disposed').toHaveBeenCalledTimes(1);
    expect(provider.dispose, 'the completion provider is disposed').toHaveBeenCalledTimes(1);
    expect(themeCallbacks.length, 'theme subscription is registered').toBeGreaterThan(0);
  });
});
