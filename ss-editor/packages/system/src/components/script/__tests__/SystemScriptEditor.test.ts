// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { ref } from 'vue';

// ======================== Composable mocks ========================
const mockEditor = {
  getValue: vi.fn(() => 'editor current code'),
  getModel: vi.fn(),
  getAction: vi.fn(() => ({ run: vi.fn() })),
  trigger: vi.fn(),
  focus: vi.fn(),
};
const mockModel = {
  getValue: vi.fn(() => 'existing code'),
  getLineCount: vi.fn(() => 1),
  getLineMaxColumn: vi.fn(() => 12),
  getLineContent: vi.fn(() => 'existing code'),
  applyEdits: vi.fn(),
};
const mockUpdateValue = vi.fn();
const mockCompletionRegister = vi.fn(() => ({ dispose: vi.fn() }));
const mockCompletionDispose = vi.fn();
const mockSetupLinting = vi.fn();
const mockValidate = vi.fn(() => ({ valid: true, errors: [] as any[] }));
const mockRunTest = vi.fn(async () => ({
  success: true,
  executionTime: 5,
  apiCalls: [],
  timestamp: 1,
}));

vi.mock('../composables/useMonacoSetup', () => ({
  useMonacoSetup: () => ({
    editorRef: ref(mockEditor),
    monacoRef: ref({}),
    updateValue: mockUpdateValue,
  }),
}));

vi.mock('../composables/useScriptCompletion', () => ({
  useScriptCompletion: () => ({
    register: mockCompletionRegister,
    dispose: mockCompletionDispose,
  }),
}));

vi.mock('../composables/useScriptLint', () => ({
  useScriptLint: () => ({
    setupLinting: mockSetupLinting,
    validate: mockValidate,
  }),
}));

vi.mock('../composables/useScriptDebug', () => ({
  useScriptDebug: () => ({
    isRunning: ref(false),
    testResult: ref(null),
    error: ref(null),
    runTest: mockRunTest,
  }),
}));

vi.mock('../composables/useScriptTemplates', () => ({
  useScriptTemplates: () => ({}),
}));

// ======================== Child component mocks ========================
vi.mock('../panels/ScriptToolbar.vue', () => ({
  default: {
    name: 'ScriptToolbar',
    emits: ['format', 'toggle-comment', 'insert-snippet', 'save', 'toggle-knowledge'],
    template: '<button class="toolbar-save-mock" @click="$emit(\'save\')">save</button>',
  },
}));
vi.mock('../panels/ScriptApiPanel.vue', () => ({
  default: { name: 'ScriptApiPanel', template: '<div class="api-panel-mock"></div>' },
}));
vi.mock('../panels/ScriptKnowledgePanel.vue', () => ({
  default: { name: 'ScriptKnowledgePanel', template: '<div class="knowledge-panel-mock"></div>' },
}));
vi.mock('../panels/ScriptDebugPanel.vue', () => ({
  default: {
    name: 'ScriptDebugPanel',
    emits: ['close', 'run-test', 'reset'],
    template: '<div class="debug-panel-mock"></div>',
  },
}));

// ======================== Helpers ========================
const BASE_PROPS = {
  mode: 'javascript',
  modelValue: 'initial code',
};

async function mountEditor(overrides: Record<string, any> = {}) {
  const mod = await import('../ScriptEditor.vue');
  return mount(mod.default, {
    props: { ...BASE_PROPS, ...overrides },
  });
}

describe('SystemScriptEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEditor.getModel.mockReturnValue(mockModel);
    mockEditor.getValue.mockReturnValue('editor current code');
    mockValidate.mockReturnValue({ valid: true, errors: [] });
    mockRunTest.mockResolvedValue({
      success: true,
      executionTime: 5,
      apiCalls: [],
      timestamp: 1,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('exposed methods', () => {
    it('exposes every documented editor method', async () => {
      const wrapper = await mountEditor();
      const vm = wrapper.vm as any;
      const exposed = [
        'getValue', 'setValue', 'formatCode', 'insertSnippet',
        'undo', 'redo', 'focus', 'validate', 'testRun', 'getEditorInstance',
      ];
      exposed.forEach((name) => {
        expect(typeof vm[name], `${name} should be exposed as a function`).toBe('function');
      });
    });

    it('getValue reads from the Monaco editor instance', async () => {
      const wrapper = await mountEditor();
      const vm = wrapper.vm as any;
      expect(vm.getValue(), 'getValue should return the editor value').toBe('editor current code');
      expect(mockEditor.getValue, 'editor getValue should be called').toHaveBeenCalled();
    });

    it('setValue updates the local value, Monaco and the modelValue event', async () => {
      const wrapper = await mountEditor();
      const vm = wrapper.vm as any;
      vm.setValue('updated code');
      expect(mockUpdateValue, 'updateValue should be called').toHaveBeenCalledWith('updated code');
      expect(wrapper.emitted('update:modelValue'), 'update:modelValue should be emitted').toBeTruthy();
      expect(wrapper.emitted('update:modelValue')![0], 'emitted value should be the new code').toEqual(['updated code']);
    });

    it('formatCode runs the Monaco format action', async () => {
      const wrapper = await mountEditor();
      const runAction = vi.fn();
      mockEditor.getAction.mockReturnValueOnce({ run: runAction });
      (wrapper.vm as any).formatCode();
      expect(mockEditor.getAction, 'format action should be requested').toHaveBeenCalledWith('editor.action.formatDocument');
      expect(runAction, 'format action should run').toHaveBeenCalled();
    });

    it('undo, redo and focus delegate to the editor instance', async () => {
      const wrapper = await mountEditor();
      const vm = wrapper.vm as any;
      vm.undo();
      vm.redo();
      vm.focus();
      expect(mockEditor.trigger, 'trigger should be called twice').toHaveBeenCalledTimes(2);
      expect(mockEditor.trigger.mock.calls[0], 'undo should be triggered').toEqual(['keyboard', 'undo', null]);
      expect(mockEditor.trigger.mock.calls[1], 'redo should be triggered').toEqual(['keyboard', 'redo', null]);
      expect(mockEditor.focus, 'focus should be called').toHaveBeenCalled();
    });

    it('getEditorInstance returns the underlying editor', async () => {
      const wrapper = await mountEditor();
      const instance = (wrapper.vm as any).getEditorInstance();
      expect(instance.getValue, 'editor instance should expose the mocked getValue').toBe(mockEditor.getValue);
    });

    it('validate stores the lint result and exposes it', async () => {
      const lintErrors = [{ line: 1, column: 2, message: 'bad syntax', severity: 'error' as const }];
      mockValidate.mockReturnValueOnce({ valid: false, errors: lintErrors });
      const wrapper = await mountEditor();
      const vm = wrapper.vm as any;
      const result = vm.validate();
      expect(result.valid, 'validate should return the invalid result').toBe(false);
      expect(vm.lintValid, 'lintValid should reflect the result').toBe(false);
      expect(vm.lintErrors, 'lintErrors should reflect the result').toEqual(lintErrors);
    });

    it('testRun passes code, mock data and context to the debug composable then emits execute', async () => {
      const mockData = { temperature: 42 };
      const mockContext = { projectId: 'project-1' };
      const wrapper = await mountEditor({ mockData, mockContext });
      const result = await (wrapper.vm as any).testRun();
      expect(mockRunTest, 'runTest should receive the editor code').toHaveBeenCalledWith('editor current code', mockData, mockContext);
      expect(result.success, 'testRun should return the debug result').toBe(true);
      expect(wrapper.emitted('execute'), 'execute should be emitted').toBeTruthy();
      expect((wrapper.emitted('execute')![0][0] as any).success, 'execute payload should be the result').toBe(true);
    });
  });

  describe('insertSnippet', () => {
    it('inserts a semicolon-terminated snippet into an empty model', async () => {
      mockModel.getValue.mockReturnValueOnce('');
      const wrapper = await mountEditor();
      (wrapper.vm as any).insertSnippet('console.log(1)');
      expect(mockModel.applyEdits, 'applyEdits should be called').toHaveBeenCalledWith([{
        range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 },
        text: 'console.log(1);',
      }]);
    });

    it('appends a snippet on a new line when the model already has code', async () => {
      mockModel.getLineCount.mockReturnValueOnce(2);
      mockModel.getLineMaxColumn.mockReturnValueOnce(6);
      mockModel.getLineContent.mockReturnValueOnce('let x = 1');
      const wrapper = await mountEditor();
      (wrapper.vm as any).insertSnippet('let y = 2');
      expect(mockModel.applyEdits.mock.calls[0][0][0].text, 'snippet should be appended with a semicolon').toBe(';\nlet y = 2;');
      expect(mockModel.applyEdits.mock.calls[0][0][0].range.startLineNumber, 'insertion should start on the last line').toBe(2);
    });

    it('does nothing when no Monaco model is available', async () => {
      mockEditor.getModel.mockReturnValueOnce(null);
      const wrapper = await mountEditor();
      (wrapper.vm as any).insertSnippet('ignored');
      expect(mockModel.applyEdits, 'applyEdits should not be called').not.toHaveBeenCalled();
    });
  });

  describe('placeholder rendering', () => {
    it('renders the placeholder when modelValue is empty', async () => {
      const wrapper = await mountEditor({ modelValue: '', placeholder: 'Write your script here' });
      const placeholder = wrapper.find('.editor-placeholder');
      expect(placeholder.exists(), 'placeholder element should exist').toBe(true);
      expect(placeholder.text(), 'placeholder text should be rendered').toBe('Write your script here');
    });

    it('hides the placeholder when modelValue has content', async () => {
      const wrapper = await mountEditor({ modelValue: 'const a = 1;', placeholder: 'Write your script here' });
      expect(wrapper.find('.editor-placeholder').exists(), 'placeholder should be hidden').toBe(false);
    });

    it('does not render a placeholder when none is supplied', async () => {
      const wrapper = await mountEditor({ modelValue: '' });
      expect(wrapper.find('.editor-placeholder').exists(), 'no placeholder should be rendered').toBe(false);
    });
  });

  describe('height normalization', () => {
    it('converts a numeric height into a pixel string', async () => {
      const wrapper = await mountEditor({ height: 420 });
      expect((wrapper.element as HTMLElement).style.height, 'numeric height should become 420px').toBe('420px');
    });

    it('keeps an explicit string height unchanged', async () => {
      const wrapper = await mountEditor({ height: '60vh' });
      expect((wrapper.element as HTMLElement).style.height, 'string height should be preserved').toBe('60vh');
    });

    it('uses a 300px default when height is omitted', async () => {
      const wrapper = await mountEditor();
      expect((wrapper.element as HTMLElement).style.height, 'default height should be 300px').toBe('300px');
    });
  });

  describe('save event', () => {
    it('emits save with the current editor value from the toolbar', async () => {
      vi.useFakeTimers();
      const wrapper = await mountEditor();
      await wrapper.find('.toolbar-save-mock').trigger('click');
      vi.advanceTimersByTime(100);
      expect(wrapper.emitted('save'), 'save should be emitted').toBeTruthy();
      expect(wrapper.emitted('save')![0], 'save payload should be the editor value').toEqual(['editor current code']);
    });

    it('emits save on Ctrl+S and prevents the browser default', async () => {
      vi.useFakeTimers();
      const wrapper = await mountEditor();
      const preventDefault = vi.fn();
      await wrapper.trigger('keydown', { key: 's', ctrlKey: true, preventDefault });
      vi.advanceTimersByTime(100);
      expect(preventDefault, 'default action should be prevented').toHaveBeenCalled();
      expect(wrapper.emitted('save'), 'save should be emitted').toBeTruthy();
      expect(wrapper.emitted('save')![0], 'save payload should be the editor value').toEqual(['editor current code']);
    });

    it('does not emit save for a plain keypress', async () => {
      vi.useFakeTimers();
      const wrapper = await mountEditor();
      await wrapper.trigger('keydown', { key: 'a' });
      vi.advanceTimersByTime(100);
      expect(wrapper.emitted('save'), 'save should not be emitted').toBeFalsy();
    });
  });

  describe('composable lifecycle', () => {
    it('registers completion and linting after Monaco becomes ready', async () => {
      vi.useFakeTimers();
      await mountEditor();
      vi.advanceTimersByTime(500);
      expect(mockCompletionRegister, 'completion should be registered').toHaveBeenCalled();
      expect(mockSetupLinting, 'linting should be set up').toHaveBeenCalled();
    });

    it('disposes completion on unmount', async () => {
      vi.useFakeTimers();
      const wrapper = await mountEditor();
      vi.advanceTimersByTime(500);
      const disposer = mockCompletionRegister.mock.results[0].value;
      wrapper.unmount();
      expect(disposer.dispose, 'completion disposer should be called').toHaveBeenCalled();
      expect(mockCompletionDispose, 'composable dispose should be called').toHaveBeenCalled();
    });
  });
});
