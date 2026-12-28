// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { reactive, nextTick } from 'vue';
import { shallowMount, flushPromises } from '@vue/test-utils';
import DataPanel from '../../graphic-editing/property/sections/data/DataPanel.vue';

const h = vi.hoisted(() => ({
  pageStore: null as any,
  pageDsStore: null as any,
  wsStore: null as any,
  graphicStoreAccessor: { applyProperty: vi.fn() },
  schemaMap: {} as Record<string, any>,
  clipboardWrite: vi.fn(),
}));

vi.mock('@scada-editor/core', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return {
    ...actual,
    useI18n: () => ({ t: (key: string) => key }),
    usePageStore: () => h.pageStore,
    BindingManager: { getGraphicStore: () => h.graphicStoreAccessor },
    ConfigTemplateManager: {
      getPluginSchema: (type: string) => h.schemaMap[type],
    },
    extractTagIds: (info: any) => (Array.isArray(info?.tagIds) ? info.tagIds : []),
  };
});

vi.mock('../../../../system/src/stores', () => ({
  usePageDataSourceStore: () => h.pageDsStore,
  useWsStore: () => h.wsStore,
}));

const BindingPanelStub = {
  name: 'BindingPanel',
  props: ['graphicProperties'],
  emits: ['change-binding', 'view-data-source', 'manual-fetch', 'select-variable', 'create-data-source'],
  template: '<div class="stub-binding-panel" />',
};
const DataSourceConfigDialogStub = {
  name: 'DataSourceConfigDialog',
  props: ['visible', 'projectId'],
  emits: ['update:visible', 'saved'],
  template: '<div class="stub-ds-dialog" />',
};
const FilterScriptEditorStub = {
  name: 'FilterScriptEditor',
  props: ['modelValue', 'fetchResult'],
  emits: ['update:modelValue'],
  template: '<div class="stub-filter-editor" />',
};
const DriverScriptEditorStub = {
  name: 'DriverScriptEditor',
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<div class="stub-driver-editor" />',
};
const FetchPanelStub = {
  name: 'FetchPanel',
  props: ['dataSourceId'],
  emits: ['fetch'],
  template: '<div class="stub-fetch-panel" />',
};
const VariableSelectorStub = {
  name: 'VariableSelector',
  props: ['visible', 'currentDataSourceId'],
  emits: ['update:visible', 'selected', 'open-source-config'],
  template: '<div class="stub-variable-selector" />',
};

const stubs = {
  BindingPanel: BindingPanelStub,
  DataSourceConfigDialog: DataSourceConfigDialogStub,
  FilterScriptEditor: FilterScriptEditorStub,
  DriverScriptEditor: DriverScriptEditorStub,
  FetchPanel: FetchPanelStub,
  VariableSelector: VariableSelectorStub,
};

function createGraphicProperties(overrides: Record<string, any> = {}) {
  return reactive({
    config: { id: 'g1', type: 'elbutton', name: 'Button' },
    dataSource: {
      type: '',
      dataSource: '',
      enabled: false,
      propertyPath: 'config.customProps.text',
      filterScript: '',
      driverScript: '',
    },
    ...overrides,
  });
}

function mountPanel(graphicProperties = createGraphicProperties()) {
  return shallowMount(DataPanel, {
    props: { graphicProperties },
    global: {
      mocks: { $t: (key: string) => key },
      stubs,
    },
  });
}

describe('DataPanel P2 component behavior', () => {
  beforeEach(() => {
    h.clipboardWrite.mockReset();
    h.clipboardWrite.mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: h.clipboardWrite },
      configurable: true,
    });

    h.graphicStoreAccessor = { applyProperty: vi.fn() };
    h.schemaMap = {
      elbutton: {
        propsPath: 'customProps',
        fields: [
          { name: 'text', label: 'Text', dataBindable: true },
          { name: 'color', label: 'Color', dataBindable: false },
        ],
      },
    };

    const graphic = { id: 'g1', dataSource: {} } as any;
    h.pageStore = reactive({
      showValueOverlay: false,
      currentPage: {
        projectId: 'proj-1',
        getGraphicById: vi.fn(() => graphic),
        updateGraphic: vi.fn(),
      } as any,
    });

    h.pageDsStore = {
      currentFetchResult: null as any,
      variables: [] as any[],
      fetchDataSourceData: vi.fn().mockResolvedValue(undefined),
      clearFetchResult: vi.fn(),
      loadGroup: vi.fn(),
      initGroup: vi.fn(),
      persistToPage: vi.fn(),
      getDataSourceById: vi.fn(),
      bindGraphicToDataSource: vi.fn(),
      addDataSource: vi.fn(),
    };

    h.wsStore = {
      connect: vi.fn().mockResolvedValue(undefined),
      subscribeTags: vi.fn(),
      isConnected: false,
      tagValues: new Map<string, any>(),
    };
  });

  describe('graphic info bar', () => {
    it('should render graphic id, name and type and call the page data store on mount', () => {
      const wrapper = mountPanel();

      const values = wrapper.findAll('.graphic-value').map((node) => node.text());
      expect(values).toContain('g1');
      expect(values).toContain('Button');
      expect(wrapper.find('.type-tag').text()).toBe('elbutton');
      expect(h.pageDsStore.initGroup).toHaveBeenCalledWith('proj-1');
      expect(wrapper.findComponent(BindingPanelStub).props('graphicProperties').config.id).toBe('g1');
    });

    it('should render placeholders when graphic properties are empty', () => {
      const wrapper = mountPanel(reactive({ config: {}, dataSource: {} }));
      expect(wrapper.findAll('.graphic-value')[0].text()).toBe('-');
      expect(wrapper.findAll('.graphic-value')[1].text()).toBe('-');
      expect(wrapper.find('.type-tag').text()).toBe('-');
      expect(wrapper.find('.copy-btn-inline').exists()).toBe(false);
    });

    it('should copy the graphic id to the clipboard', async () => {
      const wrapper = mountPanel();

      await wrapper.find('.copy-btn-inline').trigger('click');
      await flushPromises();

      expect(h.clipboardWrite).toHaveBeenCalledWith('g1');
    });

    it('should swallow clipboard errors', async () => {
      h.clipboardWrite.mockRejectedValue(new Error('denied'));
      const wrapper = mountPanel();

      await wrapper.find('.copy-btn-inline').trigger('click');
      await flushPromises();

      expect(h.clipboardWrite).toHaveBeenCalledWith('g1');
    });
  });

  describe('raw value overlay toggle', () => {
    it('should reflect pageStore.showValueOverlay and update it on change', async () => {
      const wrapper = mountPanel();
      const checkbox = wrapper.find('.overlay-toggle-checkbox');
      expect((checkbox.element as HTMLInputElement).checked).toBe(false);

      Object.defineProperty(checkbox.element, 'checked', { value: true, configurable: true });
      await checkbox.trigger('change');

      expect(h.pageStore.showValueOverlay).toBe(true);
    });

    it('should render as checked when showValueOverlay is already true', () => {
      h.pageStore.showValueOverlay = true;
      const wrapper = mountPanel();
      expect((wrapper.find('.overlay-toggle-checkbox').element as HTMLInputElement).checked).toBe(true);
    });
  });

  describe('page data source loading', () => {
    it('should load data from the page config when dataSources exist', () => {
      const pageData = {
        projectId: 'proj-2',
        dataSource: {
          dataSources: [{ id: 'ds-1' }],
          variables: [{ id: 'v1' }],
          graphicBindings: [{ graphicId: 'g1', dataSourceId: 'ds-1' }],
        },
        getGraphicById: vi.fn(),
        updateGraphic: vi.fn(),
      };
      h.pageStore.currentPage = reactive(pageData);

      mountPanel();

      expect(h.pageDsStore.loadGroup).toHaveBeenCalledWith({
        pageId: 'proj-2',
        dataSources: [{ id: 'ds-1' }],
        variables: [{ id: 'v1' }],
        graphicBindings: [{ graphicId: 'g1', dataSourceId: 'ds-1' }],
      });
      expect(h.pageDsStore.initGroup).not.toHaveBeenCalled();
    });

    it('should fall back to the default project id and initialize an empty group', () => {
      h.pageStore.currentPage = {
        getGraphicById: vi.fn(),
        updateGraphic: vi.fn(),
      };

      const wrapper = mountPanel();

      expect(h.pageDsStore.initGroup).toHaveBeenCalledWith('default');
      expect(wrapper.findComponent(DataSourceConfigDialogStub).props('projectId')).toBe('default');
    });
  });

  describe('binding state', () => {
    it('should show an unbound status and clear fetch results when there is no data source', () => {
      mountPanel();

      expect(h.pageDsStore.clearFetchResult).toHaveBeenCalled();
      expect(h.pageDsStore.fetchDataSourceData).not.toHaveBeenCalled();
    });

    it('should show a bound status and fetch data when a data source is bound', () => {
      mountPanel(createGraphicProperties({
        dataSource: {
          type: 'tag',
          dataSource: 'ds-1',
          enabled: true,
          propertyPath: 'config.customProps.text',
          filterScript: '',
          driverScript: '',
        },
      }));

      expect(h.pageDsStore.fetchDataSourceData).toHaveBeenCalledWith('ds-1');
      expect(h.pageDsStore.clearFetchResult).not.toHaveBeenCalled();
      expect(
        mountPanel(createGraphicProperties({
          dataSource: {
            type: 'tag',
            dataSource: 'ds-1',
            enabled: true,
            propertyPath: 'config.customProps.text',
          },
        })).find('.property-group .status-tag').classes(),
      ).toContain('status-success');
    });

    it('should list only data-bindable fields in the property selector', () => {
      const wrapper = mountPanel(createGraphicProperties({
        dataSource: {
          type: 'tag',
          dataSource: 'ds-1',
          enabled: true,
          propertyPath: 'config.customProps.label',
        },
      }));

      const options = wrapper.findAll('.property-selector-select option').map((o) => o.text());
      expect(options.some((text) => text.includes('Text'))).toBe(true);
      expect(options.some((text) => text.includes('Color'))).toBe(false);
      expect(options.some((text) => text.includes('config.customProps.label'))).toBe(true);
    });

    it('should not add a fallback selector option when the bound path matches a bindable field', () => {
      const wrapper = mountPanel(createGraphicProperties({
        dataSource: {
          type: 'tag',
          dataSource: 'ds-1',
          enabled: true,
          propertyPath: 'config.customProps.text',
        },
      }));

      const options = wrapper.findAll('.property-selector-select option').map((o) => o.text());
      expect(options).toHaveLength(1);
      expect(options[0]).toContain('Text');
    });

    it('should update propertyPath when the bound property selector changes', async () => {
      const props = createGraphicProperties({
        dataSource: {
          type: 'tag',
          dataSource: 'ds-1',
          enabled: true,
          propertyPath: 'config.customProps.text',
        },
      });
      const wrapper = mountPanel(props);
      const select = wrapper.find('.property-selector-select');
      (select.element as HTMLSelectElement).value = 'config.customProps.text';
      await select.trigger('change');

      expect(h.pageStore.currentPage.getGraphicById('g1').dataSource.propertyPath).toBe(
        'config.customProps.text',
      );
      expect(h.pageStore.currentPage.updateGraphic).toHaveBeenCalled();
      expect(h.pageDsStore.persistToPage).toHaveBeenCalledWith(h.pageStore.currentPage);
    });

    it('should expose the current data source id to the fetch panel', () => {
      const wrapper = mountPanel(createGraphicProperties({
        dataSource: {
          type: 'tag',
          dataSource: 'ds-7',
          enabled: true,
          propertyPath: 'config.customProps.text',
        },
      }));

      expect(wrapper.findComponent(FetchPanelStub).props('dataSourceId')).toBe('ds-7');
    });
  });

  describe('collapsible steps', () => {
    function bodyDisplay(wrapper: ReturnType<typeof mountPanel>, index: number) {
      return (wrapper.findAll('.group-body')[index].element as HTMLElement).style.display;
    }

    it('should toggle the source step body visibility', async () => {
      const wrapper = mountPanel();
      expect(bodyDisplay(wrapper, 0)).not.toBe('none');

      await wrapper.findAll('.group-label')[0].trigger('click');
      expect(bodyDisplay(wrapper, 0)).toBe('none');

      await wrapper.findAll('.group-label')[0].trigger('click');
      expect(bodyDisplay(wrapper, 0)).not.toBe('none');
    });

    it('should keep filter and driver steps locked until prerequisites are configured', async () => {
      const wrapper = mountPanel();
      const labels = wrapper.findAll('.group-label');

      expect(labels[1].classes()).toContain('group-locked');
      expect(labels[2].classes()).toContain('group-locked');
      await labels[1].trigger('click');
      expect(bodyDisplay(wrapper, 1)).toBe('none');
      await labels[2].trigger('click');
      expect(bodyDisplay(wrapper, 2)).toBe('none');
    });

    it('should unlock the filter step when a binding exists and sync script edits to the page', async () => {
      const props = createGraphicProperties({
        dataSource: {
          type: 'tag',
          dataSource: 'ds-1',
          enabled: true,
          propertyPath: 'config.customProps.text',
          filterScript: '',
          driverScript: '',
        },
      });
      const wrapper = mountPanel(props);

      await wrapper.findAll('.group-label')[1].trigger('click');
      expect(bodyDisplay(wrapper, 1)).not.toBe('none');

      const filterEditor = wrapper.findComponent(FilterScriptEditorStub);
      filterEditor.vm.$emit('update:modelValue', 'value > 1');
      await nextTick();

      expect(h.pageStore.currentPage.updateGraphic).toHaveBeenCalledWith('g1', {
        dataSource: expect.objectContaining({
          dataSource: 'ds-1',
          filterScript: 'value > 1',
          driverScript: '',
        }),
      });
    });

    it('should unlock the driver step after a filter script exists', async () => {
      const props = createGraphicProperties({
        dataSource: {
          type: 'tag',
          dataSource: 'ds-1',
          enabled: true,
          propertyPath: 'config.customProps.text',
          filterScript: 'value > 0',
          driverScript: '',
        },
      });
      const wrapper = mountPanel(props);

      expect(wrapper.findAll('.group-label')[2].classes()).not.toContain('group-locked');
      await wrapper.findAll('.group-label')[2].trigger('click');
      expect(bodyDisplay(wrapper, 2)).not.toBe('none');
    });

    it('should pass the fetch result to the filter editor', () => {
      const fetchResult = { columns: ['value'], rows: [[1]] };
      h.pageDsStore.currentFetchResult = fetchResult;
      const wrapper = mountPanel();

      expect(wrapper.findComponent(FilterScriptEditorStub).props('fetchResult')).toEqual(fetchResult);
    });
  });

  describe('dialogs and variable selector', () => {
    it('should open the variable selector on binding change requests', async () => {
      const wrapper = mountPanel();
      const selector = wrapper.findComponent(VariableSelectorStub);
      expect(selector.props('visible')).toBe(false);

      wrapper.findComponent(BindingPanelStub).vm.$emit('change-binding');
      await nextTick();

      expect(wrapper.findComponent(VariableSelectorStub).props('visible')).toBe(true);
    });

    it('should open the data source config dialog on view-data-source', async () => {
      const wrapper = mountPanel();

      wrapper.findComponent(BindingPanelStub).vm.$emit('view-data-source');
      await nextTick();

      expect(wrapper.findComponent(DataSourceConfigDialogStub).props('visible')).toBe(true);
    });

    it('should open the source config dialog from the variable selector', async () => {
      const wrapper = mountPanel();

      wrapper.findComponent(VariableSelectorStub).vm.$emit('open-source-config');
      await nextTick();

      expect(wrapper.findComponent(DataSourceConfigDialogStub).props('visible')).toBe(true);
    });

    it('should persist page data when the source config dialog is saved', async () => {
      const wrapper = mountPanel();

      wrapper.findComponent(DataSourceConfigDialogStub).vm.$emit('saved');
      await nextTick();

      expect(h.pageDsStore.persistToPage).toHaveBeenCalledWith(h.pageStore.currentPage);
    });

    it('should bind the selected data source to the graphic', async () => {
      const props = createGraphicProperties();
      const wrapper = mountPanel(props);
      h.pageDsStore.getDataSourceById.mockReturnValue({ id: 'ds-9', type: 'tag' });

      wrapper.findComponent(VariableSelectorStub).vm.$emit('selected', 'ds-9');
      await nextTick();

      expect(h.pageDsStore.bindGraphicToDataSource).toHaveBeenCalledWith(
        'g1',
        'Button',
        'elbutton',
        'ds-9',
      );
      expect(props.dataSource).toMatchObject({
        type: 'tag',
        dataSource: 'ds-9',
        enabled: true,
      });
      expect(h.pageStore.currentPage.getGraphicById('g1').dataSource).toMatchObject({
        dataSource: 'ds-9',
        enabled: true,
      });
      expect(h.pageStore.currentPage.updateGraphic).toHaveBeenCalled();
      expect(h.pageDsStore.fetchDataSourceData).toHaveBeenCalledWith('ds-9');
      expect(h.pageDsStore.persistToPage).toHaveBeenCalled();
      expect(wrapper.findComponent(VariableSelectorStub).props('visible')).toBe(false);
    });

    it('should close the variable selector without binding when the graphic name is missing', async () => {
      const props = createGraphicProperties();
      props.config.name = '';
      const wrapper = mountPanel(props);

      wrapper.findComponent(BindingPanelStub).vm.$emit('change-binding');
      await nextTick();
      expect(wrapper.findComponent(VariableSelectorStub).props('visible')).toBe(true);

      wrapper.findComponent(VariableSelectorStub).vm.$emit('selected', 'ds-9');
      await nextTick();

      expect(h.pageDsStore.bindGraphicToDataSource).not.toHaveBeenCalled();
      expect(wrapper.findComponent(VariableSelectorStub).props('visible')).toBe(false);
    });
  });

  describe('manual fetch and data source creation', () => {
    it('should ignore manual fetch when no data source is bound', async () => {
      const wrapper = mountPanel();

      wrapper.findComponent(FetchPanelStub).vm.$emit('fetch');
      await flushPromises();

      expect(h.wsStore.connect).not.toHaveBeenCalled();
      expect(h.pageDsStore.fetchDataSourceData).not.toHaveBeenCalled();
    });

    it('should connect ws, subscribe tags, fetch and apply the result to the graphic', async () => {
      const props = createGraphicProperties({
        dataSource: {
          type: 'tag',
          dataSource: 'ds-1',
          enabled: true,
          propertyPath: 'config.customProps.text',
        },
      });
      h.pageDsStore.variables = [{ dataSourceId: 'ds-1', tagId: 'tag-1' }];
      h.pageDsStore.getDataSourceById.mockReturnValue({ id: 'ds-1', type: 'tag' });
      h.pageDsStore.currentFetchResult = { items: [{ value: 42 }] };
      const wrapper = mountPanel(props);

      wrapper.findComponent(FetchPanelStub).vm.$emit('fetch');
      await flushPromises();

      expect(h.wsStore.connect).toHaveBeenCalledWith('proj-1');
      expect(h.wsStore.subscribeTags).toHaveBeenCalledWith(['tag-1']);
      expect(h.pageDsStore.fetchDataSourceData).toHaveBeenCalledWith('ds-1');
      expect(h.graphicStoreAccessor.applyProperty).toHaveBeenCalledWith(
        'g1',
        'config.customProps.text',
        42,
      );
    });

    it('should derive tag ids from the data source config when no variables exist', async () => {
      const props = createGraphicProperties({
        dataSource: {
          type: 'device',
          dataSource: 'ds-2',
          enabled: true,
          propertyPath: 'config.customProps.text',
        },
      });
      h.pageDsStore.getDataSourceById.mockReturnValue({ id: 'ds-2', tagIds: ['t-1', 't-2'] });
      const wrapper = mountPanel(props);

      wrapper.findComponent(FetchPanelStub).vm.$emit('fetch');
      await flushPromises();

      expect(h.wsStore.subscribeTags).toHaveBeenCalledWith(['t-1', 't-2']);
    });

    it('should skip ws connection when the data source has no tags', async () => {
      const props = createGraphicProperties({
        dataSource: {
          type: 'static',
          dataSource: 'ds-3',
          enabled: true,
          propertyPath: 'config.customProps.text',
        },
      });
      h.pageDsStore.getDataSourceById.mockReturnValue({ id: 'ds-3' });
      const wrapper = mountPanel(props);

      wrapper.findComponent(FetchPanelStub).vm.$emit('fetch');
      await flushPromises();

      expect(h.wsStore.connect).not.toHaveBeenCalled();
      expect(h.pageDsStore.fetchDataSourceData).toHaveBeenCalledWith('ds-3');
    });

    it('should create a data source, bind it to the graphic and fetch it', async () => {
      const props = createGraphicProperties();
      const wrapper = mountPanel(props);

      wrapper.findComponent(BindingPanelStub).vm.$emit('create-data-source', {
        name: 'My Source',
        type: 'api',
        pollingInterval: 5000,
        timeout: 3000,
        retryCount: 2,
      });
      await flushPromises();

      expect(h.pageDsStore.addDataSource).toHaveBeenCalledTimes(1);
      const created = h.pageDsStore.addDataSource.mock.calls[0][0];
      expect(created).toMatchObject({
        projectId: 'proj-1',
        name: 'My Source',
        type: 'api',
        enabled: true,
        status: 'connected',
        pollingInterval: 5000,
        timeout: 3000,
        retryCount: 2,
      });
      expect(typeof created.id).toBe('string');
      expect(created.id.startsWith('api_')).toBe(true);
      expect(h.pageDsStore.bindGraphicToDataSource).toHaveBeenCalledWith(
        'g1',
        'Button',
        'elbutton',
        created.id,
      );
      expect(props.dataSource).toMatchObject({ type: 'api', dataSource: created.id, enabled: true });
      expect(h.pageDsStore.persistToPage).toHaveBeenCalled();
      expect(h.pageDsStore.fetchDataSourceData).toHaveBeenCalledWith(created.id);
    });

    it('should still persist the page when creating a data source without graphic metadata', async () => {
      const props = createGraphicProperties();
      props.config.id = '';
      props.config.name = '';
      const wrapper = mountPanel(props);

      wrapper.findComponent(BindingPanelStub).vm.$emit('create-data-source', {
        name: 'Detached',
        type: 'static',
        pollingInterval: 1000,
        timeout: 1000,
        retryCount: 0,
      });
      await flushPromises();

      expect(h.pageDsStore.addDataSource).toHaveBeenCalledTimes(1);
      expect(h.pageDsStore.bindGraphicToDataSource).not.toHaveBeenCalled();
      expect(h.pageDsStore.persistToPage).toHaveBeenCalled();
    });
  });
});
