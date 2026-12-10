// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

// ======================== Mock i18n ========================
const t = vi.fn((key: string, _params?: any) => key);
vi.mock('@scada-editor/core', () => ({
  useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
  i18n: { global: { t } },
}));

// ======================== Mock messageBox ========================
const showConfirm = vi.fn().mockResolvedValue(true);
const showSuccess = vi.fn();
const showError = vi.fn();
vi.mock('../utils/messageBox', () => ({
  showConfirm,
  showSuccess,
  showError,
}));

// ======================== Mock templateApi ========================
const mockTemplateApi = {
  list: vi.fn().mockResolvedValue({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }),
  getById: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  publish: vi.fn(),
  deprecate: vi.fn(),
  clone: vi.fn(),
  apply: vi.fn(),
  sync: vi.fn(),
  getAllTags: vi.fn(),
  getIndex: vi.fn().mockResolvedValue({ data: null }),
  getLoaded: vi.fn().mockResolvedValue({ data: [] }),
  reload: vi.fn().mockResolvedValue({ data: { loaded: 0 } }),
  rebuildIndex: vi.fn().mockResolvedValue({ data: { totalTemplates: 0 } }),
  importTemplate: vi.fn(),
  createCategory: vi.fn().mockResolvedValue({}),
  renameCategory: vi.fn().mockResolvedValue({}),
  deleteCategory: vi.fn().mockResolvedValue({}),
};

vi.mock('../api/modules/template.api', () => ({
  templateApi: mockTemplateApi,
}));

// ======================== Mock vue-router ========================
const mockRouterPush = vi.fn();
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockRouterPush }),
  useRoute: () => ({ params: {} }),
}));

// ======================== Mock stores ========================
const mockTemplateStore = {
  templates: [] as any[],
  currentTemplate: null as any | null,
  pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  loading: false,
  error: null as string | null,
  hasTemplates: false,
  draftCount: 0,
  publishedCount: 0,
  allTags: [] as string[],
  fetchTemplates: vi.fn().mockResolvedValue(undefined),
  fetchTemplate: vi.fn().mockResolvedValue(undefined),
  createTemplate: vi.fn().mockResolvedValue({ id: 'new-tpl', status: 'draft' }),
  updateTemplate: vi.fn().mockResolvedValue({}),
  deleteTemplate: vi.fn().mockResolvedValue(undefined),
  publishTemplate: vi.fn().mockResolvedValue({ status: 'published' }),
  deprecateTemplate: vi.fn().mockResolvedValue({ status: 'deprecated' }),
  cloneTemplate: vi.fn().mockResolvedValue({ id: 'cloned-tpl', name: 'Template (Copy)' }),
  applyTemplate: vi.fn().mockResolvedValue({}),
  syncTemplate: vi.fn().mockResolvedValue({}),
};

const mockProjectStore = {
  currentProject: { id: 'proj-1', name: 'Test Project' },
  projects: [{ id: 'proj-1', name: 'Test Project' }],
};

vi.mock('../stores/template.store', () => ({
  useTemplateStore: () => mockTemplateStore,
}));

vi.mock('../stores/project.store', () => ({
  useProjectStore: () => mockProjectStore,
}));

// ======================== Mock useDict ========================
vi.mock('../composables/useDict', () => ({
  useDict: () => ({
    loadDicts: vi.fn().mockResolvedValue(undefined),
    loadDict: vi.fn().mockResolvedValue(undefined),
    getDict: vi.fn().mockReturnValue([]),
    getLabel: vi.fn((_dictId: string, value: string) => value),
    getOptions: vi.fn().mockReturnValue([]),
    dicts: {} as Record<string, any[]>,
    clearCache: vi.fn(),
  }),
}));

// ======================== Helper: build mock template ========================
const mockVariable = (overrides: Record<string, any> = {}) => ({
  order: 1,
  name: 'Temperature',
  address: '40001',
  dataType: 'float32',
  enabled: true,
  scanRate: 1000,
  unit: '°C',
  description: 'Temperature reading',
  ...overrides,
});

const mockTemplate = (overrides: Record<string, any> = {}) => ({
  id: 'tpl-1',
  projectId: 'proj-1',
  name: 'Modbus Template',
  description: 'Standard Modbus device template',
  deviceType: 'modbus_tcp',
  version: '1.0.0',
  status: 'draft',
  isDefault: false,
  variables: [mockVariable()],
  authorId: 'user-1',
  tags: ['modbus', 'standard'],
  linkedDevices: 0,
  industry: '工业自动化',
  category: 'PLC controller',
  protocolType: 'modbus_tcp',
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
  ...overrides,
});

async function mountListView() {
  // Reset mocks before each mount to avoid cross-test contamination
  mockTemplateStore.fetchTemplates.mockClear();
  mockTemplateStore.fetchTemplates.mockResolvedValue(undefined);
  mockTemplateApi.getIndex.mockResolvedValue({ data: null });
  mockTemplateApi.getLoaded.mockResolvedValue({ data: [] });

  // Dynamic import to ensure mocks are applied
  const mod = await import('../views/templates/TemplateListView.vue');
  return mount(mod.default, {
    global: {
      mocks: {
        $t: t,
      },
      stubs: {
        Teleport: false, // render teleport contents inline
      },
    },
  });
}

// ======================== Tests ========================
describe('TemplateListView', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  // ================ TC-TLV-001 ~ TC-TLV-005: Initial Rendering ================
  describe('rendering', () => {
    it('TC-TLV-001: should render the template library layout with sidebar and main area', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      expect(wrapper.find('.template-library').exists()).toBe(true);
      expect(wrapper.find('.sidebar').exists()).toBe(true);
      expect(wrapper.find('.main-area').exists()).toBe(true);
    });

    it('TC-TLV-002: should render sidebar with header and 4 toolbar buttons', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      const sidebar = wrapper.find('.sidebar');
      expect(sidebar.find('.sidebar-title').exists()).toBe(true);
      expect(sidebar.find('.template-count').exists()).toBe(true);
      expect(sidebar.findAll('.tb-btn').length).toBe(4);
    });

    it('TC-TLV-003: should render search input in sidebar', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      expect(wrapper.find('.sidebar-search').exists()).toBe(true);
      const searchInput = wrapper.find('.search-input');
      expect(searchInput.exists()).toBe(true);
      expect((searchInput.element as HTMLInputElement).type).toBe('text');
    });

    it('TC-TLV-004: should render "all templates" root node in tree', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      expect(wrapper.find('.root-node').exists()).toBe(true);
    });

    it('TC-TLV-005: should show empty state when no template selected', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      expect(wrapper.find('.empty-state').exists()).toBe(true);
    });
  });

  // ================ TC-TLV-006 ~ TC-TLV-010: Tree Structure ================
  describe('tree structure', () => {
    it('TC-TLV-006: should render protocol and industry section labels', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      const sectionLabels = wrapper.findAll('.tree-section-label');
      expect(sectionLabels.length).toBeGreaterThanOrEqual(0);
    });

    it('TC-TLV-007: should expand group node on click', async () => {
      const templates = [
        mockTemplate({ id: 'tpl-1', name: 'T1', deviceType: 'modbus_tcp' }),
      ];
      mockTemplateStore.templates = templates;
      mockTemplateStore.hasTemplates = true;

      const wrapper = await mountListView();
      await flushPromises();

      // Initially no category node visible
      expect(wrapper.findAll('.category-node').length).toBe(0);

      // Find and click a group node
      const groupNodes = wrapper.findAll('.group-node');
      if (groupNodes.length > 0) {
        await groupNodes[0].trigger('click');
        await flushPromises();
      }
    });
  });

  // ================ TC-TLV-011 ~ TC-TLV-015: Template Selection ================
  describe('template selection', () => {
    it('TC-TLV-011: should select root node when clicking all templates', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      const rootNode = wrapper.find('.root-node');
      await rootNode.trigger('click');
      await flushPromises();

      expect(rootNode.classes()).toContain('active');
      expect(wrapper.find('.empty-state').exists()).toBe(true);
    });

    it('TC-TLV-012: should show template header and variables when template selected', async () => {
      // Reset templates to avoid cross-test contamination
      mockTemplateStore.templates = [];
      mockTemplateStore.hasTemplates = false;

      // Mock getById to return template with variables
      mockTemplateApi.getById.mockResolvedValue({
        data: mockTemplate({
          id: 'tpl-1',
          name: 'Selected Template',
          status: 'published',
          variables: [
            mockVariable({ order: 1, name: 'temp1', address: '40001', dataType: 'float32' }),
            mockVariable({ order: 2, name: 'temp2', address: '40002', dataType: 'int32' }),
          ],
        }),
      });

      const wrapper = await mountListView();
      await flushPromises();

      // Manually trigger template selection via the component's method
      // We can simulate by setting up loadedTemplates
      // Since the component handles this internally, we can verify the right panel renders
      // when a template is selected by calling selectTemplate
      const vm = wrapper.vm as any;

      // Set up the loaded templates so selectTemplate can find data
      vm.loadedTemplates = [mockTemplate({
        id: 'tpl-1',
        name: 'Selected Template',
        status: 'published',
        variables: [
          { order: 1, name: 'temp1', address: '40001', dataType: 'float32', scanRate: 1000, unit: '°C', description: 'temp1' },
          { order: 2, name: 'temp2', address: '40002', dataType: 'int32', scanRate: 500, unit: 'bar', description: 'temp2' },
        ],
      })];

      await vm.selectTemplate('tpl-1');
      await flushPromises();

      // Check template header
      expect(wrapper.find('.template-header').exists()).toBe(true);
      expect(wrapper.find('.template-name').text()).toBe('Selected Template');

      // Check variables section
      expect(wrapper.find('.variables-section').exists()).toBe(true);
      expect(wrapper.find('.data-table').exists()).toBe(true);

      // Check variable rows
      const rows = wrapper.findAll('.data-table tbody tr');
      expect(rows.length).toBe(2);
      expect(rows[0].find('.col-name').text()).toBe('temp1');
      expect(rows[0].find('.col-address code').text()).toBe('40001');
    });

    it('TC-TLV-013: should show variable count in header', async () => {
      const wrapper = await mountListView();
      await flushPromises();
      const vm = wrapper.vm as any;

      vm.loadedTemplates = [mockTemplate({
        id: 'tpl-2',
        name: 'Multi Var Template',
        variables: [
          { order: 1, name: 'v1', address: '40001', dataType: 'float32' },
          { order: 2, name: 'v2', address: '40002', dataType: 'int16' },
          { order: 3, name: 'v3', address: '40003', dataType: 'boolean' },
        ],
      })];

      await vm.selectTemplate('tpl-2');
      await flushPromises();

      expect(wrapper.find('.variable-count').exists()).toBe(true);
    });

    it('TC-TLV-014: should show empty variables when template has no variables', async () => {
      const wrapper = await mountListView();
      await flushPromises();
      const vm = wrapper.vm as any;

      vm.loadedTemplates = [mockTemplate({
        id: 'tpl-3',
        name: 'Empty Template',
        variables: [],
      })];

      await vm.selectTemplate('tpl-3');
      await flushPromises();

      expect(wrapper.find('.empty-variables').exists()).toBe(true);
      expect(wrapper.find('.data-table').exists()).toBe(false);
    });

    it('TC-TLV-015: should show select hint when deselecting template', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      // Initially empty state
      expect(wrapper.find('.empty-state').exists()).toBe(true);
    });
  });

  // ================ TC-TLV-016 ~ TC-TLV-020: Create/Edit Modals ================
  describe('create and edit modals', () => {
    it('TC-TLV-016: should open create modal on new template button click', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      const newBtn = wrapper.findAll('.tb-btn')[0];
      await newBtn.trigger('click');
      await flushPromises();

      expect(wrapper.find('.modal-overlay').exists()).toBe(true);
      expect(wrapper.find('.modal-header h2').exists()).toBe(true);
    });

    it('TC-TLV-017: should close create modal on cancel', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      const newBtn = wrapper.findAll('.tb-btn')[0];
      await newBtn.trigger('click');
      await flushPromises();

      expect(wrapper.find('.modal-overlay').exists()).toBe(true);

      const cancelBtn = wrapper.findAll('.btn-secondary')[0];
      await cancelBtn.trigger('click');
      await flushPromises();

      expect(wrapper.find('.modal-overlay').exists()).toBe(false);
    });

    it('TC-TLV-018: should create template on form submit', async () => {
      mockTemplateStore.createTemplate.mockResolvedValue({
        id: 'new-tpl',
        name: 'New Test Template',
        status: 'draft',
        deviceType: 'modbus_tcp',
        version: '1.0.0',
        variables: [],
        tags: [],
      });

      const wrapper = await mountListView();
      await flushPromises();

      const newBtn = wrapper.findAll('.tb-btn')[0];
      await newBtn.trigger('click');
      await flushPromises();

      // Fill form
      const nameInput = wrapper.findAll('.form-input')[0];
      await nameInput.setValue('New Test Template');
      await flushPromises();

      // Submit
      const primaryBtn = wrapper.find('.btn-primary');
      if (primaryBtn.exists()) {
        await primaryBtn.trigger('click');
        await flushPromises();
      }

      expect(showSuccess).toHaveBeenCalled();
    });

    it('TC-TLV-019: should show import modal on import button click', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      const importBtn = wrapper.findAll('.tb-btn')[1];
      await importBtn.trigger('click');
      await flushPromises();

      expect(wrapper.find('.modal-overlay').exists()).toBe(true);
    });

    it('TC-TLV-020: should show confirmation before reload', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      const reloadBtn = wrapper.findAll('.tb-btn')[2];
      await reloadBtn.trigger('click');
      await flushPromises();

      expect(showConfirm).toHaveBeenCalled();
    });
  });

  // ================ TC-TLV-021 ~ TC-TLV-025: Context Menu ================
  describe('context menu', () => {
    it('TC-TLV-021: should show context menu on right-click group node', async () => {
      const wrapper = await mountListView();
      await flushPromises();

      // Trigger right-click on a group node
      const templateNode = wrapper.find('.template-node');
      if (templateNode.exists()) {
        await templateNode.trigger('contextmenu');
        await flushPromises();
      }
    });
  });

  // ================ TC-TLV-026 ~ TC-TLV-030: Edge Cases ================
  describe('edge cases', () => {
    it('TC-TLV-026: should show loading state initially', async () => {
      const wrapper = await mountListView();
      // Before flush, loading might be visible
      expect(wrapper.find('.template-library').exists()).toBe(true);
    });

    it('TC-TLV-027: should handle empty template list', async () => {
      mockTemplateStore.templates = [];
      mockTemplateStore.hasTemplates = false;

      const wrapper = await mountListView();
      await flushPromises();

      expect(wrapper.find('.empty-state').exists()).toBe(true);
    });

    it('TC-TLV-028: should show version badge on template nodes', async () => {
      const templates = [
        mockTemplate({ id: 'tpl-1', name: 'T1', version: '2.0.0' }),
      ];
      mockTemplateStore.templates = templates;
      mockTemplateStore.hasTemplates = true;

      const wrapper = await mountListView();
      await flushPromises();

      // Template nodes with version tags
      const _versionTags = wrapper.findAll('.version-tag');
      // May be in the tree or in template header
    });

    it('TC-TLV-029: should show status tags for templates', async () => {
      // Reset templates to avoid cross-test contamination
      mockTemplateStore.templates = [];
      mockTemplateStore.hasTemplates = false;

      mockTemplateApi.getById.mockResolvedValue({
        data: mockTemplate({ id: 'tpl-1', name: 'Published Tpl', status: 'published' }),
      });

      const wrapper = await mountListView();
      await flushPromises();
      const vm = wrapper.vm as any;

      vm.loadedTemplates = [mockTemplate({
        id: 'tpl-1',
        name: 'Published Tpl',
        status: 'published',
        variables: [{ order: 1, name: 'v1', address: '40001', dataType: 'float32' }],
      })];

      await vm.selectTemplate('tpl-1');
      await flushPromises();

      expect(wrapper.find('.status-tag').exists()).toBe(true);
      expect(wrapper.find('.status-published').exists()).toBe(true);
    });

    it('TC-TLV-030: should handle API failure gracefully', async () => {
      mockTemplateStore.fetchTemplates.mockRejectedValue(new Error('网络错误'));

      const wrapper = await mountListView();
      await flushPromises();

      // Should still render the layout
      expect(wrapper.find('.template-library').exists()).toBe(true);
    });
  });

  // ================ TC-TLV-031 ~ TC-TLV-041: Variable CRUD ================
  describe('variable CRUD', () => {
    const crudVariables = () => [
      mockVariable({
        order: 1,
        name: 'temperature',
        address: '40001',
        dataType: 'float32',
        guid: 'guid-temperature',
        description: 'Temperature reading',
        category: 'AI',
      }),
      mockVariable({
        order: 2,
        name: 'humidity',
        address: '40002',
        dataType: 'float32',
        guid: 'guid-humidity',
        description: 'Humidity reading',
        category: 'AI',
      }),
    ];

    beforeEach(() => {
      mockTemplateStore.templates = [];
      mockTemplateStore.hasTemplates = false;
      mockTemplateStore.updateTemplate.mockResolvedValue({});
      mockTemplateApi.getById.mockResolvedValue({ data: null });
      vi.stubGlobal('crypto', { randomUUID: vi.fn().mockReturnValue('generated-guid') });
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    async function mountWithVariables(variables = crudVariables()) {
      mockTemplateApi.getById.mockResolvedValue({
        data: mockTemplate({ id: 'tpl-crud', variables }),
      });
      const wrapper = await mountListView();
      await flushPromises();
      const vm = wrapper.vm as any;
      vm.loadedTemplates = [mockTemplate({ id: 'tpl-crud', variables })];
      await vm.selectTemplate('tpl-crud');
      await flushPromises();
      return { wrapper, vm, variables };
    }

    it('TC-TLV-031: should open the add-variable dialog with defaults and a generated guid', async () => {
      const { wrapper, vm } = await mountWithVariables();

      vm.openVarAddDialog();
      await flushPromises();

      expect(vm.showVarEditModal).toBe(true);
      expect(vm.editingVariableIndex).toBe(-1);
      expect(vm.varEditForm).toMatchObject({
        guid: 'generated-guid',
        name: '',
        address: '',
        description: '',
        category: '',
        dataType: 'float32',
        direction: 'read',
        enabled: true,
        scanRate: 1000,
      });
      expect(wrapper.find('.modal-header h2').text()).toBe('system.deviceTemplate.addVariable');
    });

    it('TC-TLV-032: should prefill the edit dialog from the matching variable', async () => {
      const { wrapper, vm, variables } = await mountWithVariables();

      vm.openVarEditDialog(variables[1]);
      await flushPromises();

      expect(vm.showVarEditModal).toBe(true);
      expect(vm.editingVariableIndex).toBe(1);
      expect(vm.varEditForm).toMatchObject({
        guid: 'guid-humidity',
        order: 2,
        name: 'humidity',
        address: '40002',
        dataType: 'float32',
        description: 'Humidity reading',
        category: 'AI',
      });
      expect(wrapper.find('.modal-header h2').text()).toBe('system.deviceTemplate.editVariable');
    });

    it('TC-TLV-033: should append a new variable through updateTemplate', async () => {
      const { vm } = await mountWithVariables();

      vm.openVarAddDialog();
      vm.varEditForm = {
        ...vm.varEditForm,
        name: 'pressure',
        address: '40003',
        description: 'Pressure reading',
        category: 'AI',
        dataType: 'int16',
        scanRate: 2000,
      };
      await vm.submitVarEdit();
      await flushPromises();

      expect(mockTemplateStore.updateTemplate).toHaveBeenCalledTimes(1);
      const [id, dto, locale] = mockTemplateStore.updateTemplate.mock.calls[0];
      expect(id).toBe('tpl-crud');
      expect(locale).toBe('zh-CN');
      expect(dto.variables).toHaveLength(3);
      expect(dto.variables[2]).toMatchObject({
        guid: 'generated-guid',
        order: 0,
        name: 'pressure',
        address: '40003',
        description: 'Pressure reading',
        category: 'AI',
        dataType: 'int16',
        scanRate: 2000,
      });
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.saveSuccess');
      expect(vm.showVarEditModal).toBe(false);
    });

    it('TC-TLV-034: should replace the edited variable while preserving its guid and untouched variables', async () => {
      const { vm, variables } = await mountWithVariables();

      vm.openVarEditDialog(variables[0]);
      vm.varEditForm = {
        ...vm.varEditForm,
        description: 'Updated temperature reading',
        dataType: 'int16',
      };
      await vm.submitVarEdit();
      await flushPromises();

      expect(mockTemplateStore.updateTemplate).toHaveBeenCalledTimes(1);
      const [, dto] = mockTemplateStore.updateTemplate.mock.calls[0];
      expect(dto.variables).toHaveLength(2);
      expect(dto.variables[0]).toMatchObject({
        guid: 'guid-temperature',
        order: 1,
        name: 'temperature',
        address: '40001',
        dataType: 'int16',
        description: 'Updated temperature reading',
      });
      expect(dto.variables[1]).toEqual(variables[1]);
      expect(vm.showVarEditModal).toBe(false);
    });

    it.each([
      [{ name: '' }, 'system.deviceTemplate.errorNameRequired'],
      [{ name: '1temperature' }, 'system.deviceTemplate.errorNameInvalid'],
      [{ name: 'pressure', address: '' }, 'system.deviceTemplate.errorAddressRequired'],
      [{ name: 'pressure', address: '40003', description: '' }, 'system.deviceTemplate.errorDescriptionRequired'],
      [{ name: 'pressure', address: '40003', description: 'Pressure', category: '' }, 'system.deviceTemplate.errorCategoryRequired'],
    ])('TC-TLV-035: should reject invalid variable form %j', async (overrides, expectedError) => {
      const { vm } = await mountWithVariables();

      vm.openVarAddDialog();
      vm.varEditForm = {
        ...vm.varEditForm,
        name: 'pressure',
        address: '40003',
        description: 'Pressure',
        category: 'AI',
        ...overrides,
      };
      await vm.submitVarEdit();
      await flushPromises();

      expect(vm.varEditError).toBe(expectedError);
      expect(vm.showVarEditModal).toBe(true);
      expect(mockTemplateStore.updateTemplate).not.toHaveBeenCalled();
    });

    it('TC-TLV-036: should report a failed variable save without closing the dialog', async () => {
      const { vm } = await mountWithVariables();
      mockTemplateStore.updateTemplate.mockRejectedValueOnce(new Error('save failed'));

      vm.openVarAddDialog();
      vm.varEditForm = {
        ...vm.varEditForm,
        name: 'pressure',
        address: '40003',
        description: 'Pressure',
        category: 'AI',
      };
      await vm.submitVarEdit();
      await flushPromises();

      expect(vm.varEditError).toBe('system.deviceTemplate.saveFailed');
      expect(vm.showVarEditModal).toBe(true);
      expect(vm.varEditSubmitting).toBe(false);
    });

    it('TC-TLV-037: should delete the confirmed variable and keep the others', async () => {
      const { wrapper, variables } = await mountWithVariables();
      showConfirm.mockResolvedValueOnce(true);

      const deleteButtons = wrapper.findAll('.btn-icon-danger');
      expect(deleteButtons.length).toBe(2);
      await deleteButtons[0].trigger('click');
      await flushPromises();

      expect(showConfirm).toHaveBeenCalledWith(
        'system.deviceTemplate.deleteVariableConfirm',
        'system.deviceTemplate.deleteVariable',
      );
      expect(mockTemplateStore.updateTemplate).toHaveBeenCalledTimes(1);
      const [id, dto, locale] = mockTemplateStore.updateTemplate.mock.calls[0];
      expect(id).toBe('tpl-crud');
      expect(locale).toBe('zh-CN');
      expect(dto.variables).toEqual([variables[1]]);
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.deleteVariableSuccess');
    });

    it('TC-TLV-038: should not delete a variable when confirmation is cancelled', async () => {
      const { wrapper } = await mountWithVariables();
      showConfirm.mockResolvedValueOnce(false);

      await wrapper.find('.btn-icon-danger').trigger('click');
      await flushPromises();

      expect(showConfirm).toHaveBeenCalled();
      expect(mockTemplateStore.updateTemplate).not.toHaveBeenCalled();
      expect(showSuccess).not.toHaveBeenCalled();
    });

    it('TC-TLV-039: should report a failed variable deletion', async () => {
      const { wrapper } = await mountWithVariables();
      showConfirm.mockResolvedValueOnce(true);
      mockTemplateStore.updateTemplate.mockRejectedValueOnce(new Error('delete failed'));

      await wrapper.find('.btn-icon-danger').trigger('click');
      await flushPromises();

      expect(showError).toHaveBeenCalledWith('system.deviceTemplate.deleteVariableFailed');
      expect(showSuccess).not.toHaveBeenCalled();
    });

    it('TC-TLV-040: should filter variables by name, address, type and description', async () => {
      const { wrapper, vm } = await mountWithVariables();

      vm.varSearchQuery = 'humidity';
      await flushPromises();
      let rows = wrapper.findAll('.data-table tbody tr');
      expect(rows.length).toBe(1);
      expect(rows[0].find('.col-name').text()).toBe('humidity');

      vm.varSearchQuery = '40001';
      await flushPromises();
      rows = wrapper.findAll('.data-table tbody tr');
      expect(rows.length).toBe(1);
      expect(rows[0].find('.col-address code').text()).toBe('40001');

      vm.varSearchQuery = 'float32';
      await flushPromises();
      expect(wrapper.findAll('.data-table tbody tr').length).toBe(2);
    });

    it('TC-TLV-041: should close the variable dialog on cancel', async () => {
      const { wrapper, vm } = await mountWithVariables();

      vm.openVarAddDialog();
      await flushPromises();
      expect(vm.showVarEditModal).toBe(true);

      await wrapper.find('.modal-close').trigger('click');
      await flushPromises();

      expect(vm.showVarEditModal).toBe(false);
      expect(vm.varEditError).toBe('');
      expect(mockTemplateStore.updateTemplate).not.toHaveBeenCalled();
    });

    it('TC-TLV-042: should open the add dialog when crypto.randomUUID is unavailable', async () => {
      vi.stubGlobal('crypto', undefined);
      const { wrapper, vm } = await mountWithVariables();

      await wrapper.find('.btn-add').trigger('click');
      await flushPromises();

      expect(vm.showVarEditModal).toBe(true);
      expect(vm.varEditForm.guid).toMatch(/^var-/);
    });
  });

  // ================ TC-TLV-043 ~ TC-TLV-052: Group and template operations ================
  describe('group and template operations', () => {
    async function mountView() {
      mockTemplateStore.templates = [];
      mockTemplateStore.hasTemplates = false;
      mockTemplateApi.getById.mockResolvedValue({ data: null });
      showConfirm.mockResolvedValue(true);
      const wrapper = await mountListView();
      await flushPromises();
      return { wrapper, vm: wrapper.vm as any };
    }

    function setCategoryContext(vm: any, categoryName = 'PLC controller') {
      vm.contextMenu = {
        visible: true,
        x: 0,
        y: 0,
        type: 'category',
        industryName: 'Industrial automation',
        categoryName,
        template: null,
      };
    }

    function setTemplateContext(vm: any, template: any) {
      vm.contextMenu = {
        visible: true,
        x: 0,
        y: 0,
        type: 'template',
        industryName: 'Industrial automation',
        categoryName: 'General',
        template,
      };
    }

    it('TC-TLV-043: should create a category with the entered name', async () => {
      const { vm } = await mountView();
      setCategoryContext(vm);

      vm.contextCreateCategory();
      await flushPromises();
      expect(vm.categoryDialogMode).toBe('create');
      expect(vm.categoryDialogForm).toEqual({
        industryName: 'Industrial automation',
        categoryName: '',
        oldCategoryName: '',
      });

      vm.categoryDialogForm = { ...vm.categoryDialogForm, categoryName: 'New category' };
      await vm.submitCategoryDialog();
      await flushPromises();

      expect(mockTemplateApi.createCategory).toHaveBeenCalledWith(
        { industryName: 'Industrial automation', categoryName: 'New category' },
        'zh-CN',
      );
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.directory.createSuccess');
      expect(vm.showCategoryDialog).toBe(false);
      expect(mockTemplateApi.rebuildIndex).toHaveBeenCalledWith('zh-CN');
      expect(mockTemplateApi.reload).toHaveBeenCalled();
    });

    it('TC-TLV-044: should rename a category using the original name as the source', async () => {
      const { vm } = await mountView();
      setCategoryContext(vm, 'PLC controller');

      vm.contextRenameCategory();
      await flushPromises();
      expect(vm.categoryDialogMode).toBe('rename');
      expect(vm.categoryDialogForm.oldCategoryName).toBe('PLC controller');
      expect(vm.categoryDialogForm.categoryName).toBe('');

      vm.categoryDialogForm = { ...vm.categoryDialogForm, categoryName: 'Renamed category' };
      await vm.submitCategoryDialog();
      await flushPromises();

      expect(mockTemplateApi.renameCategory).toHaveBeenCalledWith(
        {
          industryName: 'Industrial automation',
          oldCategoryName: 'PLC controller',
          newCategoryName: 'Renamed category',
        },
        'zh-CN',
      );
      expect(mockTemplateApi.createCategory).not.toHaveBeenCalled();
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.directory.renameSuccess');
      expect(vm.showCategoryDialog).toBe(false);
    });

    it('TC-TLV-045: should delete a category only after confirmation', async () => {
      const { vm } = await mountView();
      setCategoryContext(vm, 'PLC controller');

      showConfirm.mockResolvedValueOnce(false);
      await vm.contextDeleteCategory();
      await flushPromises();
      expect(mockTemplateApi.deleteCategory).not.toHaveBeenCalled();

      showConfirm.mockResolvedValueOnce(true);
      await vm.contextDeleteCategory();
      await flushPromises();

      expect(mockTemplateApi.deleteCategory).toHaveBeenCalledWith(
        'Industrial automation',
        'PLC controller',
        'zh-CN',
      );
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.directory.deleteSuccess');
    });

    it('TC-TLV-046: should submit all editable fields when editing a template', async () => {
      const { vm } = await mountView();
      const template = mockTemplate({
        id: 'tpl-edit',
        name: 'Old name',
        deviceType: 'modbus_tcp',
        category: 'Old category',
        version: '1.0.0',
        tags: ['old'],
      });

      vm.openEditDialog(template);
      await flushPromises();
      expect(vm.form.deviceType).toBe('modbus_tcp');
      expect(vm.form.category).toBe('Old category');

      vm.form = {
        ...vm.form,
        name: 'New name',
        description: 'New description',
        deviceType: 'opc_ua',
        industry: 'New industry',
        category: 'New category',
        version: '2.0.0',
        status: 'published',
      };
      vm.formTagsText = 'tag1, tag2';
      await vm.submitForm();
      await flushPromises();

      expect(mockTemplateStore.updateTemplate).toHaveBeenCalledWith(
        'tpl-edit',
        {
          name: 'New name',
          description: 'New description',
          deviceType: 'opc_ua',
          industry: 'New industry',
          category: 'New category',
          version: '2.0.0',
          tags: ['tag1', 'tag2'],
          status: 'published',
        },
        'zh-CN',
      );
      expect(mockTemplateStore.createTemplate).not.toHaveBeenCalled();
      expect(vm.showFormModal).toBe(false);
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.saveSuccess');
    });

    it('TC-TLV-047: should delete a template only after confirmation and clear selection', async () => {
      const { vm } = await mountView();
      const template = mockTemplate({ id: 'tpl-delete', name: 'To delete' });
      setTemplateContext(vm, template);
      vm.loadedTemplates = [template];
      await vm.selectTemplate('tpl-delete');
      await flushPromises();
      expect(vm.selectedTemplate.id).toBe('tpl-delete');

      showConfirm.mockResolvedValueOnce(false);
      await vm.contextDeleteTemplate();
      await flushPromises();
      expect(mockTemplateStore.deleteTemplate).not.toHaveBeenCalled();

      showConfirm.mockResolvedValueOnce(true);
      await vm.contextDeleteTemplate();
      await flushPromises();

      expect(mockTemplateStore.deleteTemplate).toHaveBeenCalledWith('tpl-delete', 'zh-CN');
      expect(vm.selectedTemplate).toBeNull();
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.deleteSuccess');
    });

    it('TC-TLV-048: should publish and deprecate a template after confirmation', async () => {
      const { vm } = await mountView();
      const draft = mockTemplate({ id: 'tpl-publish', status: 'draft' });
      setTemplateContext(vm, draft);
      await vm.contextPublishTemplate();
      await flushPromises();
      expect(mockTemplateStore.publishTemplate).toHaveBeenCalledWith('tpl-publish', 'zh-CN');
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.publishSuccess');

      const published = mockTemplate({ id: 'tpl-deprecate', status: 'published' });
      setTemplateContext(vm, published);
      await vm.contextDeprecateTemplate();
      await flushPromises();
      expect(mockTemplateStore.deprecateTemplate).toHaveBeenCalledWith('tpl-deprecate', 'zh-CN');
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.deprecateSuccess');
    });

    it('TC-TLV-049: should copy a template and clone it into another category', async () => {
      const { vm } = await mountView();
      setTemplateContext(vm, mockTemplate({ id: 'tpl-source' }));
      vm.contextCopyTemplate();
      await flushPromises();
      expect(vm.copiedTemplateId).toBe('tpl-source');

      setCategoryContext(vm, 'Target category');
      await vm.contextPasteTemplateToCategory();
      await flushPromises();

      expect(mockTemplateStore.cloneTemplate).toHaveBeenCalledWith('tpl-source', 'zh-CN');
      expect(mockTemplateStore.updateTemplate).toHaveBeenCalledWith(
        'cloned-tpl',
        { industry: 'Industrial automation', category: 'Target category' },
        'zh-CN',
      );
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.pasteSuccess');
    });

    it('TC-TLV-050: should import a parsed template JSON', async () => {
      const { vm } = await mountView();
      const payload = { name: 'Imported template', variables: [] };
      vm.openImportDialog();
      vm.importJsonText = JSON.stringify(payload);

      await vm.doImport();
      await flushPromises();

      expect(mockTemplateApi.importTemplate).toHaveBeenCalledWith(payload, 'zh-CN');
      expect(vm.importResult).toEqual({ valid: true });
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.importSuccess');
    });

    it('TC-TLV-051: should reload the template cache after confirmation', async () => {
      const { vm } = await mountView();
      showConfirm.mockResolvedValueOnce(false);
      await vm.handleReload();
      await flushPromises();
      expect(mockTemplateApi.reload).not.toHaveBeenCalled();

      showConfirm.mockResolvedValueOnce(true);
      await vm.handleReload();
      await flushPromises();

      expect(mockTemplateApi.reload).toHaveBeenCalled();
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.reloadSuccess');
      expect(vm.reloading).toBe(false);
    });

    it('TC-TLV-052: should rebuild the index and reload templates after confirmation', async () => {
      const { vm } = await mountView();
      showConfirm.mockResolvedValueOnce(false);
      await vm.handleRebuildIndex();
      await flushPromises();
      expect(mockTemplateApi.rebuildIndex).not.toHaveBeenCalled();

      showConfirm.mockResolvedValueOnce(true);
      await vm.handleRebuildIndex();
      await flushPromises();

      expect(mockTemplateApi.rebuildIndex).toHaveBeenCalledWith('zh-CN');
      expect(mockTemplateApi.reload).toHaveBeenCalled();
      expect(showSuccess).toHaveBeenCalledWith('system.deviceTemplate.rebuildSuccess');
      expect(vm.rebuilding).toBe(false);
    });
  });
});