<template>
  <div class="reports-page">
    <div class="reports-layout">
      <!-- ==================== Left: template / report / schedule library ==================== -->
      <aside class="sidebar">
        <div class="sidebar-header">
          <h3 class="sidebar-title">
            {{ t('system.reports.library') }}
          </h3>
          <button
            class="tb-btn"
            :title="t('system.reports.newReport')"
            @click="openDesigner('blank')"
          >
            +
          </button>
        </div>

        <div class="sidebar-search">
          <input
            v-model="searchQuery"
            type="text"
            class="search-input"
            :placeholder="t('system.reports.searchPlaceholder')"
          >
        </div>

        <div class="sidebar-tabs">
          <button
            v-for="tab in sidebarTabs"
            :key="tab.value"
            class="sidebar-tab"
            :class="{ active: sidebarTab === tab.value }"
            @click="sidebarTab = tab.value"
          >
            {{ tab.label }} ({{ tab.count }})
          </button>
        </div>

        <SsLoading
          v-if="listLoading"
          :text="t('system.reports.loading')"
          size="small"
        />
        <div
          v-else
          class="sidebar-list"
        >
          <!-- Templates -->
          <template v-if="sidebarTab === 'templates'">
            <div
              v-if="!filteredTemplates.length"
              class="sidebar-empty"
            >
              {{ t('system.reports.noTemplates') }}
            </div>
            <div
              v-for="tpl in filteredTemplates"
              :key="tpl.id"
              class="list-item"
              :class="{ active: selectedTemplateId === tpl.id }"
              @click="selectTemplate(tpl)"
            >
              <div class="list-item-title">
                {{ tpl.name }}
              </div>
              <div class="list-item-meta">
                {{ typeLabel(tpl.type) }} · {{ formatDate(tpl.createdAt) }}
              </div>
              <div class="list-item-actions">
                <button @click.stop="openDesigner('template', tpl)">
                  {{ t('system.reports.useTemplate') }}
                </button>
                <button @click.stop="deleteTemplateItem(tpl)">
                  {{ t('system.reports.delete') }}
                </button>
              </div>
            </div>
          </template>

          <!-- Saved report designs -->
          <template v-else-if="sidebarTab === 'reports'">
            <div
              v-if="!filteredConfigs.length"
              class="sidebar-empty"
            >
              {{ t('system.reports.noReports') }}
            </div>
            <div
              v-for="cfg in filteredConfigs"
              :key="cfg.id"
              class="list-item"
              :class="{ active: activeConfigId === cfg.id }"
              @click="selectConfig(cfg)"
            >
              <div class="list-item-title">
                {{ cfg.name }}
              </div>
              <div class="list-item-meta">
                {{ typeLabel(configType(cfg)) }} · {{ formatDate(cfg.createdAt) }}
              </div>
              <div class="list-item-actions">
                <button @click.stop="openDesigner('config', cfg)">
                  {{ t('system.reports.editDesign') }}
                </button>
                <button @click.stop="deleteConfigItem(cfg)">
                  {{ t('system.reports.delete') }}
                </button>
              </div>
            </div>
          </template>

          <!-- Scheduled exports -->
          <template v-else>
            <div
              v-if="!filteredSchedules.length"
              class="sidebar-empty"
            >
              {{ t('system.reports.noSchedules') }}
            </div>
            <div
              v-for="sch in filteredSchedules"
              :key="sch.id"
              class="list-item"
            >
              <div class="list-item-title">
                {{ templateName(sch.templateId) || t('system.reports.defaultReport') }}
              </div>
              <div class="list-item-meta">
                {{ sch.cronExpression }} · {{ sch.exportFormat.toUpperCase() }} ·
                {{ sch.enabled ? t('system.reports.enabled') : t('system.reports.disabled') }}
              </div>
              <div class="list-item-actions">
                <button @click.stop="deleteScheduleItem(sch)">
                  {{ t('system.reports.delete') }}
                </button>
              </div>
            </div>
          </template>
        </div>
      </aside>

      <!-- ==================== Right: design summary + preview ==================== -->
      <main class="main-area">
        <div class="main-header">
          <div>
            <h1 class="page-title">
              {{ activeDesign?.name || t('system.reports.title') }}
            </h1>
            <p class="page-subtitle">
              {{ activeDesign?.description || t('system.reports.pageSubtitle') }}
            </p>
          </div>
          <div class="main-header-actions">
            <button
              class="btn btn-secondary"
              :disabled="!activeDesign"
              @click="openDesigner('design')"
            >
              {{ t('system.reports.editDesign') }}
            </button>
            <button
              class="btn btn-primary"
              @click="openDesigner('blank')"
            >
              {{ t('system.reports.newReport') }}
            </button>
          </div>
        </div>

        <!-- Active design overview -->
        <div
          v-if="activeDesign"
          class="design-summary"
        >
          <span class="summary-chip">
            <b>{{ t('system.reports.reportType') }}:</b> {{ typeLabel(activeDesign.type) }}
          </span>
          <span class="summary-chip">
            <b>{{ t('system.reports.dataSource') }}:</b> {{ sourceTypeLabel(activeDesign.dataSource.type) }}
          </span>
          <span class="summary-chip">
            <b>{{ t('system.reports.tags') }}:</b> {{ activeDesign.dataSource.tagIds?.length || 0 }}
          </span>
          <span class="summary-chip">
            <b>{{ t('system.reports.interval') }}:</b> {{ activeDesign.dataSource.interval || '-' }}
          </span>
          <span class="summary-chip">
            <b>{{ t('system.reports.scheduleSettings') }}:</b>
            {{ activeDesign.schedule?.enabled ? activeDesign.schedule.cronExpression : t('system.reports.disabled') }}
          </span>
        </div>

        <!-- Preview toolbar -->
        <div class="toolbar">
          <div class="toolbar-field">
            <label class="field-label">
              {{ t('system.reports.reportType') }}
            </label>
            <select
              v-model="reportType"
              class="form-select"
            >
              <option
                v-for="opt in reportTypeOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </option>
            </select>
          </div>

          <div
            v-if="reportType === 'daily'"
            class="toolbar-field"
          >
            <label class="field-label">
              {{ t('system.reports.date') }}
            </label>
            <input
              v-model="dateValue"
              type="date"
              class="form-input"
            >
          </div>

          <div
            v-else-if="reportType === 'monthly'"
            class="toolbar-field"
          >
            <label class="field-label">
              {{ t('system.reports.month') }}
            </label>
            <input
              v-model="monthValue"
              type="month"
              class="form-input"
            >
          </div>

          <template v-else>
            <div class="toolbar-field">
              <label class="field-label">
                {{ t('system.reports.dateRange') }}
              </label>
              <TimeRangePicker
                v-model="dateRange"
                mode="date"
                size="sm"
              />
            </div>
            <div
              v-if="reportType === 'custom' || reportType === 'trend'"
              class="toolbar-field"
            >
              <label class="field-label">
                {{ t('system.reports.granularity') }}
              </label>
              <select
                v-model="granularity"
                class="form-select form-select--sm"
              >
                <option
                  v-for="opt in granularityOptions"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </option>
              </select>
            </div>
          </template>

          <div class="toolbar-actions">
            <button
              class="btn btn-primary"
              :disabled="generating || !canGenerate"
              @click="handleGenerate"
            >
              {{ generating ? t('system.reports.generating') : t('system.reports.generate') }}{{ generating ? '...' : '' }}
            </button>

            <select
              v-model="exportFormat"
              class="form-select form-select--sm"
              :disabled="!currentReport"
            >
              <option
                v-for="opt in exportFormatOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </option>
            </select>
            <button
              class="btn btn-secondary"
              :disabled="exporting || !currentReport"
              @click="handleExport"
            >
              {{ exporting ? t('system.reports.exporting') : t('system.reports.export') }}{{ exporting ? '...' : '' }}
            </button>
          </div>
        </div>

        <SsLoading
          v-if="generating"
          :text="t('system.reports.generating')"
          size="small"
        />
        <template v-else-if="currentReport">
          <div class="report-meta">
            <span class="meta-item">
              <span class="meta-label">{{ t('system.reports.reportId') }}:</span>
              <span class="meta-value">{{ currentReport.id }}</span>
            </span>
            <span class="meta-item">
              <span class="meta-label">{{ t('system.reports.generatedAt') }}:</span>
              <span class="meta-value">{{ formatDateTime(currentReport.generatedAt) }}</span>
            </span>
          </div>

          <div
            v-if="summary"
            class="summary-grid"
          >
            <div class="summary-card">
              <div class="summary-label">
                {{ t('system.reports.totalDevices') }}
              </div>
              <div class="summary-value">
                {{ summary.totalDevices }}
              </div>
            </div>
            <div class="summary-card">
              <div class="summary-label">
                {{ t('system.reports.onlineDevices') }}
              </div>
              <div class="summary-value summary-value--online">
                {{ summary.onlineDevices }}
              </div>
            </div>
            <div class="summary-card">
              <div class="summary-label">
                {{ t('system.reports.offlineDevices') }}
              </div>
              <div class="summary-value summary-value--offline">
                {{ summary.offlineDevices }}
              </div>
            </div>
            <div class="summary-card">
              <div class="summary-label">
                {{ t('system.reports.totalAlarms') }}
              </div>
              <div class="summary-value summary-value--alarm">
                {{ summary.totalAlarms }}
              </div>
            </div>
            <div class="summary-card">
              <div class="summary-label">
                {{ t('system.reports.avgDataQuality') }}
              </div>
              <div class="summary-value">
                {{ formatPercent(summary.avgDataQuality) }}
              </div>
            </div>
          </div>

          <div
            v-if="charts.length > 0"
            class="section-title"
          >
            {{ t('system.reports.charts') }}
          </div>
          <div class="charts-grid">
            <div
              v-for="(chart, idx) in charts"
              :key="idx"
              class="chart-card"
              :class="{ 'full-width': chart.type === 'line' || chart.type === 'bar' }"
            >
              <div class="chart-card-header">
                <h3>{{ chart.title }}</h3>
              </div>
              <div class="chart-body">
                <v-chart
                  :option="buildChartOption(chart)"
                  autoresize
                  style="height: 320px"
                />
              </div>
            </div>
          </div>

          <div
            v-if="items.length > 0"
            class="section-title"
          >
            {{ t('system.reports.itemsTable') }}
          </div>
          <div
            v-if="items.length > 0"
            class="items-table-wrap"
          >
            <table class="items-table">
              <thead>
                <tr>
                  <th>{{ t('system.reports.itemLabel') }}</th>
                  <th>{{ t('system.reports.itemValue') }}</th>
                  <th>{{ t('system.reports.itemUnit') }}</th>
                  <th>{{ t('system.reports.itemTrend') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(item, idx) in items"
                  :key="idx"
                >
                  <td>{{ item.label }}</td>
                  <td>{{ item.value }}</td>
                  <td>{{ item.unit || '-' }}</td>
                  <td>
                    <span
                      class="tag"
                      :class="'tag--' + trendTagType(item.trend)"
                    >
                      {{ trendLabel(item.trend) }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <div
          v-else
          class="empty-state"
        >
          {{ t('system.reports.noData') }}
        </div>
      </main>
    </div>

    <!-- ==================== Report designer dialog ==================== -->
    <div
      v-if="showDesigner"
      class="modal-overlay"
      @click.self="closeDesigner"
    >
      <div class="modal modal-lg">
        <div class="modal-header">
          <h2>{{ editingTemplateId ? t('system.reports.editTemplate') : t('system.reports.designerTitle') }}</h2>
          <button
            class="modal-close"
            @click="closeDesigner"
          >
            ×
          </button>
        </div>
        <div class="modal-body">
          <div
            v-if="designerError"
            class="form-error"
          >
            {{ designerError }}
          </div>

          <section class="form-section">
            <h3>{{ t('system.reports.basicInfo') }}</h3>
            <div class="form-grid">
              <label class="form-field">
                <span>{{ t('system.reports.reportName') }} *</span>
                <input
                  v-model="designerForm.name"
                  class="form-input"
                >
              </label>
              <label class="form-field">
                <span>{{ t('system.reports.reportType') }}</span>
                <select
                  v-model="designerForm.type"
                  class="form-select"
                >
                  <option
                    v-for="opt in reportTypeOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </option>
                </select>
              </label>
              <label class="form-field form-field--full">
                <span>{{ t('system.reports.reportDescription') }}</span>
                <textarea
                  v-model="designerForm.description"
                  class="form-input form-textarea"
                  rows="2"
                />
              </label>
            </div>
          </section>

          <section class="form-section">
            <h3>{{ t('system.reports.dataSource') }}</h3>
            <div class="form-grid">
              <label class="form-field">
                <span>{{ t('system.reports.sourceType') }}</span>
                <select
                  v-model="designerForm.dataSource.type"
                  class="form-select"
                >
                  <option
                    v-for="opt in sourceTypeOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </option>
                </select>
              </label>
              <label class="form-field">
                <span>{{ t('system.reports.aggregation') }}</span>
                <select
                  v-model="designerForm.dataSource.aggregation"
                  class="form-select"
                >
                  <option
                    v-for="opt in aggregationOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </option>
                </select>
              </label>
              <label class="form-field">
                <span>{{ t('system.reports.interval') }}</span>
                <select
                  v-model="designerForm.dataSource.interval"
                  class="form-select"
                >
                  <option
                    v-for="opt in intervalOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </option>
                </select>
              </label>
              <label
                v-if="designerForm.dataSource.type === 'alarm'"
                class="form-field"
              >
                <span>{{ t('system.reports.alarmLevels') }}</span>
                <input
                  v-model="alarmLevelsText"
                  class="form-input"
                  :placeholder="t('system.reports.alarmLevelsPlaceholder')"
                >
              </label>
            </div>

            <div
              v-if="designerForm.dataSource.type === 'history' || designerForm.dataSource.type === 'realtime'"
              class="tag-picker"
            >
              <div class="tag-picker-header">
                <span>{{ t('system.reports.tags') }}</span>
                <input
                  v-model="tagSearch"
                  type="text"
                  class="form-input form-input--sm"
                  :placeholder="t('system.reports.searchTags')"
                >
              </div>
              <div class="tag-picker-list">
                <label
                  v-for="tag in filteredTags"
                  :key="tag.id"
                  class="picker-item"
                >
                  <input
                    v-model="designerForm.dataSource.tagIds"
                    type="checkbox"
                    :value="tag.id"
                  >
                  <span>{{ tag.name }}</span>
                  <small>{{ tag.address }}</small>
                </label>
                <div
                  v-if="!filteredTags.length"
                  class="picker-empty"
                >
                  {{ t('system.reports.noTags') }}
                </div>
              </div>
            </div>

            <label
              v-if="designerForm.dataSource.type === 'alarm' || designerForm.dataSource.type === 'device'"
              class="form-field form-field--full"
            >
              <span>{{ t('system.reports.devices') }}</span>
              <select
                v-model="designerForm.dataSource.deviceIds"
                class="form-select form-multiselect"
                size="4"
                multiple
              >
                <option
                  v-for="dev in availableDevices"
                  :key="dev.id"
                  :value="dev.id"
                >
                  {{ dev.deviceName || dev.deviceCode }}
                </option>
              </select>
            </label>

            <label
              v-if="designerForm.dataSource.type === 'custom'"
              class="form-field form-field--full"
            >
              <span>{{ t('system.reports.customQuery') }}</span>
              <textarea
                v-model="designerForm.dataSource.query"
                class="form-input form-textarea"
                rows="3"
                :placeholder="t('system.reports.customQueryPlaceholder')"
              />
            </label>
          </section>

          <section class="form-section">
            <h3>{{ t('system.reports.columns') }}</h3>
            <div class="column-rows">
              <div
                v-for="(col, idx) in designerForm.columns"
                :key="idx"
                class="column-row"
              >
                <input
                  v-model="col.field"
                  class="form-input"
                  :placeholder="t('system.reports.columnField')"
                >
                <input
                  v-model="col.label"
                  class="form-input"
                  :placeholder="t('system.reports.columnLabel')"
                >
                <button
                  class="tb-btn"
                  :title="t('system.reports.removeColumn')"
                  @click="removeColumn(idx)"
                >
                  ×
                </button>
              </div>
              <button
                class="btn btn-secondary btn-sm"
                @click="addColumn"
              >
                + {{ t('system.reports.addColumn') }}
              </button>
            </div>
          </section>

          <section class="form-section">
            <h3>{{ t('system.reports.scheduleSettings') }}</h3>
            <div class="form-grid">
              <label class="form-field">
                <span>{{ t('system.reports.cronExpression') }}</span>
                <input
                  v-model="designerForm.schedule.cronExpression"
                  class="form-input"
                  placeholder="0 0 8 * *"
                >
              </label>
              <label class="form-field">
                <span>{{ t('system.reports.exportFormat') }}</span>
                <select
                  v-model="designerForm.schedule.format"
                  class="form-select"
                >
                  <option value="excel">
                    {{ t('system.reports.formatExcel') }}
                  </option>
                  <option value="pdf">
                    {{ t('system.reports.formatPdf') }}
                  </option>
                </select>
              </label>
              <label class="checkbox-field">
                <input
                  v-model="designerForm.schedule.enabled"
                  type="checkbox"
                >
                {{ t('system.reports.scheduleEnabled') }}
              </label>
            </div>
          </section>
        </div>
        <div class="modal-footer">
          <button
            class="btn btn-secondary"
            @click="closeDesigner"
          >
            {{ t('system.reports.cancel') }}
          </button>
          <button
            class="btn btn-secondary"
            :disabled="designerSaving"
            @click="saveDesign(true)"
          >
            {{ editingTemplateId ? t('system.reports.updateTemplate') : t('system.reports.saveAsTemplate') }}
          </button>
          <button
            class="btn btn-primary"
            :disabled="designerSaving"
            @click="saveDesign(false)"
          >
            {{ t('system.reports.saveAsReport') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from '@scada-editor/core';
import { SsLoading, TimeRangePicker } from '@scada-editor/shared';
import type { TimeRange } from '@scada-editor/shared';
import { use } from 'echarts/core';
import { LineChart, PieChart, BarChart } from 'echarts/charts';
import { TitleComponent, TooltipComponent, LegendComponent, GridComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import VChart from 'vue-echarts';
import { reportApi } from '../../api/modules/report.api';
import type {
  Report,
  ReportType,
  ReportGranularity,
  ReportChart,
  ReportItem,
  ReportSummary,
  ReportExportFormat,
  ReportDesignConfig,
  ReportDataSourceConfig,
  ReportDataSourceType,
  ReportScheduleSettings,
  ReportTemplate,
  ReportScheduleTask,
  SavedReportConfig,
  ReportAggregation,
} from '../../api/modules/report.api';
import { datatagApi } from '../../api/modules/datatag.api';
import { deviceApi } from '../../api/modules/device.api';
import type { DataTag, Device } from '../../api/types/api';
import { useProjectStore } from '../../stores/project.store';
import { showSuccess, showError } from '../../utils/messageBox';

use([
  CanvasRenderer,
  LineChart,
  PieChart,
  BarChart,
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent,
]);

const { t } = useI18n();
const projectStore = useProjectStore();

// ==================== Types & constants ====================

interface DesignerForm extends ReportDesignConfig {
  dataSource: ReportDataSourceConfig;
  schedule: ReportScheduleSettings;
  columns: NonNullable<ReportDesignConfig['columns']>;
}

type SidebarTab = 'templates' | 'reports' | 'schedules';

const GRANULARITIES: ReportGranularity[] = ['hour', 'day', 'month'];
const INTERVALS = ['1m', '5m', '1h', '1d', '1w', '1mo'];
const AGGREGATIONS: ReportAggregation[] = ['mean', 'max', 'min', 'sum', 'count', 'first', 'last', 'median'];

// ==================== Library state ====================

const sidebarTab = ref<SidebarTab>('reports');
const searchQuery = ref('');
const listLoading = ref(false);
const templates = ref<ReportTemplate[]>([]);
const savedConfigs = ref<SavedReportConfig[]>([]);
const schedules = ref<ReportScheduleTask[]>([]);
const selectedTemplateId = ref<string | null>(null);

// ==================== Preview state ====================

const reportType = ref<ReportType>('daily');
const dateValue = ref<string>(formatDate(Date.now()));
const monthValue = ref<string>(formatMonth(Date.now()));
const dateRange = ref<TimeRange>({
  start: formatDate(Date.now() - 6 * 24 * 60 * 60 * 1000),
  end: formatDate(Date.now()),
});
const granularity = ref<ReportGranularity>('day');
const exportFormat = ref<ReportExportFormat>('excel');
const generating = ref(false);
const exporting = ref(false);
const currentReport = ref<Report | null>(null);
const activeDesign = ref<ReportDesignConfig | null>(null);
const activeConfigId = ref<string | null>(null);

// ==================== Designer state ====================

const showDesigner = ref(false);
const designerSaving = ref(false);
const designerError = ref('');
const editingTemplateId = ref<string | null>(null);
const designerForm = ref<DesignerForm>(createBlankDesign());
const availableTags = ref<DataTag[]>([]);
const availableDevices = ref<Device[]>([]);
const tagSearch = ref('');
const alarmLevelsText = ref('');

// ==================== Computed ====================

const sidebarTabs = computed(() => [
  { value: 'templates' as const, label: t('system.reports.tabTemplates'), count: templates.value.length },
  { value: 'reports' as const, label: t('system.reports.tabReports'), count: savedConfigs.value.length },
  { value: 'schedules' as const, label: t('system.reports.tabSchedules'), count: schedules.value.length },
]);

const matchesSearch = (value: string) => !searchQuery.value || value.toLowerCase().includes(searchQuery.value.toLowerCase());

const filteredTemplates = computed(() => templates.value.filter((tpl) => matchesSearch(tpl.name)));
const filteredConfigs = computed(() => savedConfigs.value.filter((cfg) => matchesSearch(`${cfg.name} ${cfg.description ?? ''}`)));
const filteredSchedules = computed(() => schedules.value.filter((sch) => matchesSearch(`${sch.cronExpression} ${templateName(sch.templateId)}`)));

const reportTypeOptions = computed(() => [
  { label: t('system.reports.typeDaily'), value: 'daily' as ReportType },
  { label: t('system.reports.typeMonthly'), value: 'monthly' as ReportType },
  { label: t('system.reports.typeCustom'), value: 'custom' as ReportType },
  { label: t('system.reports.typeAlarm'), value: 'alarm' as ReportType },
  { label: t('system.reports.typeTrend'), value: 'trend' as ReportType },
]);

const sourceTypeOptions = computed(() => [
  { label: t('system.reports.sourceHistory'), value: 'history' as ReportDataSourceType },
  { label: t('system.reports.sourceRealtime'), value: 'realtime' as ReportDataSourceType },
  { label: t('system.reports.sourceAlarm'), value: 'alarm' as ReportDataSourceType },
  { label: t('system.reports.sourceDevice'), value: 'device' as ReportDataSourceType },
  { label: t('system.reports.sourceCustom'), value: 'custom' as ReportDataSourceType },
]);

const aggregationOptions = computed(() => AGGREGATIONS.map((value) => ({ label: value, value })));
const intervalOptions = computed(() => INTERVALS.map((value) => ({ label: value, value })));

const granularityOptions = computed(() => [
  { label: t('system.reports.granularityHour'), value: 'hour' as ReportGranularity },
  { label: t('system.reports.granularityDay'), value: 'day' as ReportGranularity },
  { label: t('system.reports.granularityMonth'), value: 'month' as ReportGranularity },
]);

const exportFormatOptions = computed(() => [
  { label: t('system.reports.formatExcel'), value: 'excel' as ReportExportFormat },
  { label: t('system.reports.formatPdf'), value: 'pdf' as ReportExportFormat },
  { label: t('system.reports.formatHtml'), value: 'html' as ReportExportFormat },
]);

const filteredTags = computed(() => {
  const keyword = tagSearch.value.trim().toLowerCase();
  if (!keyword) return availableTags.value;
  return availableTags.value.filter((tag) =>
    `${tag.name} ${tag.address}`.toLowerCase().includes(keyword),
  );
});

const summary = computed<ReportSummary | null>(() => currentReport.value?.data?.summary ?? null);
const items = computed<ReportItem[]>(() => currentReport.value?.data?.items ?? []);
const charts = computed<ReportChart[]>(() => currentReport.value?.data?.charts ?? []);

const canGenerate = computed(() => {
  if (reportType.value === 'daily') return !!dateValue.value;
  if (reportType.value === 'monthly') return !!monthValue.value;
  return !!dateRange.value.start && !!dateRange.value.end;
});

// ==================== Utility methods ====================

function createBlankDesign(): DesignerForm {
  return {
    name: '',
    description: '',
    type: 'daily',
    dataSource: {
      type: 'history',
      tagIds: [],
      deviceIds: [],
      alarmLevels: [],
      aggregation: 'mean',
      interval: '1h',
    },
    columns: [],
    schedule: {
      enabled: false,
      cronExpression: '0 0 8 * *',
      format: 'excel',
    },
    timeRange: {
      start: formatDate(Date.now() - 6 * 24 * 60 * 60 * 1000),
      end: formatDate(Date.now()),
    },
    granularity: 'day',
  };
}

function normalizeDesign(config: unknown, name?: string, type?: ReportType): ReportDesignConfig {
  const raw = (config ?? {}) as Partial<ReportDesignConfig>;
  const base = createBlankDesign();
  return {
    ...base,
    ...raw,
    name: name ?? raw.name ?? '',
    type: type ?? raw.type ?? base.type,
    dataSource: { ...base.dataSource, ...(raw.dataSource ?? {}) },
    columns: Array.isArray(raw.columns) ? raw.columns : base.columns,
    schedule: { ...base.schedule, ...(raw.schedule ?? {}) },
  };
}

function unwrap<T>(res: unknown): T {
  const wrapper = res as { data?: T };
  return (wrapper && wrapper.data !== undefined ? wrapper.data : res) as T;
}

function asGranularity(value: unknown): ReportGranularity | null {
  return GRANULARITIES.includes(value as ReportGranularity) ? value as ReportGranularity : null;
}

function reportError(err: unknown, fallback: string): void {
  if ((err as { _errorHandled?: boolean })?._errorHandled) return;
  const response = (err as { response?: { data?: { message?: string } } })?.response;
  showError(response?.data?.message || (err as Error)?.message || fallback);
}

/** Read a CSS variable value (used for echarts colors) */
function cssVar(name: string): string {
  const styles = getComputedStyle(document.documentElement);
  return styles.getPropertyValue(name).trim();
}

/** Get the echarts color configuration for the current theme */
function chartColors() {
  return {
    text: cssVar('--text'),
    textSecondary: cssVar('--text-secondary'),
    border: cssVar('--border'),
    surface: cssVar('--surface'),
    primary: cssVar('--primary'),
    success: cssVar('--status-success'),
    warning: cssVar('--status-warning'),
    danger: cssVar('--status-error'),
    palette: [
      cssVar('--chart-1') || cssVar('--primary'),
      cssVar('--chart-2') || cssVar('--status-success'),
      cssVar('--chart-3') || cssVar('--status-warning'),
      cssVar('--chart-4') || cssVar('--status-error'),
      cssVar('--chart-5'),
      cssVar('--chart-7'),
    ],
  };
}

function formatDate(ts: number | string | Date): string {
  const d = ts instanceof Date ? ts : new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatMonth(ts: number | string | Date): string {
  return formatDate(ts).slice(0, 7);
}

function formatDateTime(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return `${formatDate(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatPercent(value: number | undefined): string {
  if (value == null) return '-';
  return `${Math.round(value * 100)}%`;
}

function typeLabel(type: ReportType): string {
  if (type === 'daily') return t('system.reports.typeDaily');
  if (type === 'monthly') return t('system.reports.typeMonthly');
  if (type === 'custom') return t('system.reports.typeCustom');
  if (type === 'alarm') return t('system.reports.typeAlarm');
  return t('system.reports.typeTrend');
}

function sourceTypeLabel(type: ReportDataSourceType): string {
  if (type === 'history') return t('system.reports.sourceHistory');
  if (type === 'realtime') return t('system.reports.sourceRealtime');
  if (type === 'alarm') return t('system.reports.sourceAlarm');
  if (type === 'device') return t('system.reports.sourceDevice');
  return t('system.reports.sourceCustom');
}

function trendLabel(trend: ReportItem['trend']): string {
  if (trend === 'up') return t('system.reports.trendUp');
  if (trend === 'down') return t('system.reports.trendDown');
  return t('system.reports.trendStable');
}

function trendTagType(trend: ReportItem['trend']): 'success' | 'error' | 'default' {
  if (trend === 'up') return 'success';
  if (trend === 'down') return 'error';
  return 'default';
}

function buildChartOption(chart: ReportChart) {
  const colors = chartColors();
  const baseAxis = {
    axisLabel: { color: colors.textSecondary, fontSize: 11 },
    axisLine: { lineStyle: { color: colors.border } },
  };

  if (chart.type === 'pie') {
    return {
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, textStyle: { color: colors.textSecondary } },
      series: [
        {
          type: 'pie',
          radius: ['40%', '70%'],
          center: ['50%', '45%'],
          label: { color: colors.text },
          data: chart.labels.map((label, i) => ({
            value: chart.datasets[0]?.data[i] ?? 0,
            name: label,
            itemStyle: { color: colors.palette[i % colors.palette.length] },
          })),
        },
      ],
    };
  }

  if (chart.type === 'bar') {
    return {
      tooltip: { trigger: 'axis' },
      legend: {
        bottom: 0,
        textStyle: { color: colors.textSecondary },
        data: chart.datasets.map((d) => d.label),
      },
      grid: { left: 48, right: 20, top: 20, bottom: 40 },
      xAxis: { type: 'category', data: chart.labels, ...baseAxis },
      yAxis: { type: 'value', ...baseAxis, splitLine: { lineStyle: { color: colors.border } } },
      series: chart.datasets.map((d, i) => ({
        name: d.label,
        type: 'bar',
        data: d.data,
        itemStyle: { color: d.color || colors.palette[i % colors.palette.length] },
      })),
    };
  }

  return {
    tooltip: { trigger: 'axis' },
    legend: {
      bottom: 0,
      textStyle: { color: colors.textSecondary },
      data: chart.datasets.map((d) => d.label),
    },
    grid: { left: 48, right: 20, top: 20, bottom: 40 },
    xAxis: { type: 'category', data: chart.labels, ...baseAxis },
    yAxis: { type: 'value', ...baseAxis, splitLine: { lineStyle: { color: colors.border } } },
    series: chart.datasets.map((d, i) => ({
      name: d.label,
      type: 'line',
      data: d.data,
      smooth: true,
      symbol: 'none',
      lineStyle: { color: d.color || colors.palette[i % colors.palette.length], width: 2 },
      areaStyle: { opacity: 0.1 },
    })),
  };
}

/** Get the current project ID */
function getProjectId(): string | null {
  const project = projectStore.projects[0] ?? projectStore.currentProject;
  return project?.projectId ?? null;
}

// ==================== Library methods ====================

async function loadLibrary(): Promise<void> {
  const projectId = getProjectId();
  if (!projectId) return;
  listLoading.value = true;
  try {
    const [tplResult, cfgResult, schResult] = await Promise.allSettled([
      reportApi.getTemplates(projectId),
      reportApi.getReportConfigs(projectId),
      reportApi.getSchedules(projectId),
    ]);
    if (tplResult.status === 'fulfilled') templates.value = unwrap<ReportTemplate[]>(tplResult.value) ?? [];
    if (cfgResult.status === 'fulfilled') savedConfigs.value = unwrap<SavedReportConfig[]>(cfgResult.value) ?? [];
    if (schResult.status === 'fulfilled') schedules.value = unwrap<ReportScheduleTask[]>(schResult.value) ?? [];
  } finally {
    listLoading.value = false;
  }
}

function configType(cfg: SavedReportConfig): ReportType {
  const config = (cfg.config ?? {}) as Partial<ReportDesignConfig>;
  return config.type ?? 'custom';
}

function templateName(templateId: string | null): string {
  if (!templateId) return '';
  return templates.value.find((tpl) => tpl.id === templateId)?.name ?? '';
}

function applyDesignToToolbar(design: ReportDesignConfig): void {
  reportType.value = design.type;
  const sourceGranularity = asGranularity(design.dataSource.interval);
  granularity.value = design.granularity ?? sourceGranularity ?? granularity.value;
  if (design.timeRange?.start && design.timeRange?.end) {
    dateRange.value = { start: design.timeRange.start, end: design.timeRange.end };
  }
}

function selectConfig(cfg: SavedReportConfig): void {
  activeConfigId.value = cfg.id;
  selectedTemplateId.value = null;
  activeDesign.value = normalizeDesign(cfg.config, cfg.name);
  applyDesignToToolbar(activeDesign.value);
  currentReport.value = null;
}

function selectTemplate(tpl: ReportTemplate): void {
  selectedTemplateId.value = tpl.id;
  openDesigner('template', tpl);
}

async function deleteConfigItem(cfg: SavedReportConfig): Promise<void> {
  const projectId = getProjectId();
  if (!projectId || !window.confirm(`${t('system.reports.deleteConfirm')} "${cfg.name}"?`)) return;
  try {
    await reportApi.deleteReportConfig(projectId, cfg.id);
    if (activeConfigId.value === cfg.id) {
      activeConfigId.value = null;
      activeDesign.value = null;
    }
    await loadLibrary();
    showSuccess(t('system.reports.deleteSuccess'));
  } catch (err) {
    reportError(err, t('system.reports.deleteFailed'));
  }
}

async function deleteTemplateItem(tpl: ReportTemplate): Promise<void> {
  const projectId = getProjectId();
  if (!projectId || !window.confirm(`${t('system.reports.deleteConfirm')} "${tpl.name}"?`)) return;
  try {
    await reportApi.deleteTemplate(projectId, tpl.id);
    if (selectedTemplateId.value === tpl.id) selectedTemplateId.value = null;
    await loadLibrary();
    showSuccess(t('system.reports.deleteSuccess'));
  } catch (err) {
    reportError(err, t('system.reports.deleteFailed'));
  }
}

async function deleteScheduleItem(sch: ReportScheduleTask): Promise<void> {
  const projectId = getProjectId();
  if (!projectId || !window.confirm(`${t('system.reports.deleteConfirm')} "${sch.cronExpression}"?`)) return;
  try {
    await reportApi.deleteSchedule(projectId, sch.id);
    await loadLibrary();
    showSuccess(t('system.reports.deleteSuccess'));
  } catch (err) {
    reportError(err, t('system.reports.deleteFailed'));
  }
}

// ==================== Designer methods ====================

type DesignerSource = 'blank' | 'template' | 'config' | 'design';

async function openDesigner(source: DesignerSource, item?: ReportTemplate | SavedReportConfig): Promise<void> {
  designerError.value = '';
  editingTemplateId.value = null;

  if (source === 'template' && item) {
    const tpl = item as ReportTemplate;
    designerForm.value = normalizeDesign(tpl.config, tpl.name, tpl.type) as DesignerForm;
    editingTemplateId.value = tpl.id;
  } else if (source === 'config' && item) {
    const cfg = item as SavedReportConfig;
    designerForm.value = normalizeDesign(cfg.config, cfg.name) as DesignerForm;
  } else if (source === 'design' && activeDesign.value) {
    designerForm.value = normalizeDesign(activeDesign.value) as DesignerForm;
  } else {
    designerForm.value = createBlankDesign();
  }

  const sourceType = designerForm.value.dataSource.type;
  alarmLevelsText.value = (designerForm.value.dataSource.alarmLevels ?? []).join(',');
  if (sourceType !== 'history' && sourceType !== 'realtime') tagSearch.value = '';

  showDesigner.value = true;
  await loadDesignerOptions();
}

function closeDesigner(): void {
  showDesigner.value = false;
  designerError.value = '';
}

async function loadDesignerOptions(): Promise<void> {
  const projectId = getProjectId();
  if (!projectId) return;
  try {
    const [tagResult, deviceResult] = await Promise.allSettled([
      datatagApi.search(projectId, { page: 1, limit: 100 }),
      deviceApi.list(projectId, { page: 1, pageSize: 100 }),
    ]);
    if (tagResult.status === 'fulfilled') availableTags.value = tagResult.value?.data ?? [];
    if (deviceResult.status === 'fulfilled') availableDevices.value = deviceResult.value?.data ?? [];
  } catch {
    // Keep the designer usable even when the option lists cannot be loaded
  }
}

function addColumn(): void {
  designerForm.value.columns.push({ field: '', label: '' });
}

function removeColumn(index: number): void {
  designerForm.value.columns.splice(index, 1);
}

function buildBackendConfig(design: DesignerForm): Record<string, unknown> {
  return {
    ...design,
    tagIds: design.dataSource.tagIds ?? [],
    deviceIds: design.dataSource.deviceIds ?? [],
    alarmLevels: design.dataSource.alarmLevels ?? [],
    aggregation: design.dataSource.aggregation,
    interval: design.dataSource.interval,
    granularity: design.granularity ?? asGranularity(design.dataSource.interval) ?? undefined,
  };
}

async function syncTemplateSchedule(templateId: string, design: DesignerForm): Promise<void> {
  const projectId = getProjectId();
  if (!projectId) return;
  const existing = await unwrap<ReportScheduleTask[]>(await reportApi.getSchedules(projectId));
  for (const sch of existing.filter((s) => s.templateId === templateId)) {
    await reportApi.deleteSchedule(projectId, sch.id);
  }
  if (!design.schedule.enabled || !design.schedule.cronExpression) return;
  await reportApi.createSchedule(projectId, {
    templateId,
    cronExpression: design.schedule.cronExpression.trim(),
    exportFormat: design.schedule.format === 'pdf' ? 'pdf' : 'excel',
    enabled: true,
  });
}

async function saveDesign(asTemplate: boolean): Promise<void> {
  const projectId = getProjectId();
  if (!projectId) {
    designerError.value = t('system.reports.noProject');
    return;
  }
  const design = JSON.parse(JSON.stringify(designerForm.value)) as DesignerForm;
  design.name = design.name?.trim();
  if (!design.name) {
    designerError.value = t('system.reports.nameRequired');
    return;
  }
  if (design.dataSource.type === 'alarm') {
    design.dataSource.alarmLevels = alarmLevelsText.value
      .split(',')
      .map((level) => level.trim())
      .filter(Boolean);
  }
  design.timeRange = design.timeRange ?? {
    start: dateRange.value.start,
    end: dateRange.value.end,
  };
  designerError.value = '';
  designerSaving.value = true;

  try {
    if (asTemplate) {
      const payload = {
        name: design.name,
        type: design.type,
        config: buildBackendConfig(design),
      };
      const saved = editingTemplateId.value
        ? await unwrap<ReportTemplate>(await reportApi.updateTemplate(projectId, editingTemplateId.value, payload))
        : await unwrap<ReportTemplate>(await reportApi.createTemplate(projectId, payload));
      try {
        await syncTemplateSchedule(saved.id, design);
        if (design.schedule.enabled) showSuccess(t('system.reports.scheduleCreated'));
      } catch (err) {
        reportError(err, t('system.reports.scheduleFailed'));
      }
      showSuccess(t('system.reports.templateSaved'));
      selectedTemplateId.value = saved.id;
    } else {
      const saved = await unwrap<SavedReportConfig>(await reportApi.saveReportConfig(projectId, {
        name: design.name,
        description: design.description,
        config: buildBackendConfig(design),
      }));
      activeDesign.value = design;
      activeConfigId.value = saved?.id ?? null;
      applyDesignToToolbar(design);
      showSuccess(t('system.reports.configSaved'));
    }
    closeDesigner();
    await loadLibrary();
  } catch (err) {
    reportError(err, t('system.reports.saveFailed'));
    designerError.value = t('system.reports.saveFailed');
  } finally {
    designerSaving.value = false;
  }
}

// ==================== Generate / export methods ====================

function resolveDesignParams() {
  const source = activeDesign.value?.dataSource;
  return {
    tagIds: source?.tagIds?.length ? source.tagIds : undefined,
    deviceIds: source?.deviceIds?.length ? source.deviceIds : undefined,
    levels: source?.alarmLevels?.length ? source.alarmLevels : undefined,
    granularity: activeDesign.value?.granularity ?? asGranularity(source?.interval) ?? granularity.value,
  };
}

async function handleGenerate(): Promise<void> {
  const projectId = getProjectId();
  if (!projectId) {
    showError(t('system.reports.noProject'));
    return;
  }

  const params = resolveDesignParams();
  generating.value = true;
  try {
    let res: unknown;
    if (reportType.value === 'daily') {
      res = await reportApi.generateDaily(projectId, { date: dateValue.value });
    } else if (reportType.value === 'monthly') {
      res = await reportApi.generateMonthly(projectId, { month: monthValue.value });
    } else if (reportType.value === 'alarm') {
      res = await reportApi.generateAlarm(projectId, {
        startDate: dateRange.value.start,
        endDate: dateRange.value.end,
        levels: params.levels,
        deviceIds: params.deviceIds,
      });
    } else if (reportType.value === 'trend') {
      res = await reportApi.generateTrend(projectId, {
        startDate: dateRange.value.start,
        endDate: dateRange.value.end,
        tagIds: params.tagIds ?? [],
        granularity: params.granularity,
      });
    } else {
      res = await reportApi.generateCustom(projectId, {
        startDate: dateRange.value.start,
        endDate: dateRange.value.end,
        tagIds: params.tagIds,
        deviceIds: params.deviceIds,
        granularity: params.granularity,
      });
    }
    currentReport.value = unwrap<Report>(res);
    showSuccess(t('system.reports.generateSuccess'));
  } catch (err) {
    reportError(err, t('system.reports.generateFailed'));
  } finally {
    generating.value = false;
  }
}

async function handleExport(): Promise<void> {
  if (!currentReport.value) return;
  const projectId = getProjectId();
  if (!projectId) {
    showError(t('system.reports.noProject'));
    return;
  }

  exporting.value = true;
  try {
    const result = unwrap<{ fileName?: string; fileUrl?: string }>(
      await reportApi.exportReport(projectId, currentReport.value.id, { format: exportFormat.value }),
    );
    const fileName = result?.fileName;
    if (fileName) {
      try {
        const blob = await reportApi.downloadReportFile(projectId, currentReport.value.id, fileName);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } catch {
        // Fall back to the file URL returned by the backend
        if (result.fileUrl) {
          const link = document.createElement('a');
          link.href = result.fileUrl;
          link.download = fileName;
          link.target = '_blank';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
      }
    }
    showSuccess(t('system.reports.exportSuccess'));
  } catch (err) {
    reportError(err, t('system.reports.exportFailed'));
  } finally {
    exporting.value = false;
  }
}

// ==================== Lifecycle ====================

onMounted(async () => {
  if (!projectStore.projects.length) {
    await projectStore.fetchProjects();
  }
  await loadLibrary();
});
</script>

<style scoped>
.reports-page {
  min-height: 100%;
  padding: 20px 24px;
  background: var(--background);
}

.reports-layout {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  min-height: calc(100vh - 120px);
}

/* ==================== Left library ==================== */

.sidebar {
  width: 264px;
  flex: 0 0 264px;
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 120px);
  background: var(--surface);
  border: 1px solid var(--border-light);
  border-radius: 10px;
  overflow: hidden;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px 10px;
}

.sidebar-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.tb-btn {
  width: 24px;
  height: 24px;
  padding: 0;
  font-size: 16px;
  line-height: 1;
  color: var(--text-secondary);
  background: transparent;
  border: 1px solid var(--border-light);
  border-radius: 5px;
  cursor: pointer;
}

.tb-btn:hover {
  color: var(--primary);
  border-color: var(--primary);
}

.sidebar-search {
  padding: 0 12px 10px;
}

.search-input {
  width: 100%;
  height: 30px;
  padding: 0 10px;
  box-sizing: border-box;
  font-size: 12px;
  font-family: inherit;
  color: var(--text);
  background: var(--background);
  border: 1px solid var(--border-light);
  border-radius: 6px;
  outline: none;
}

.search-input:focus {
  border-color: var(--primary);
}

.sidebar-tabs {
  display: flex;
  border-top: 1px solid var(--border-light);
  border-bottom: 1px solid var(--border-light);
}

.sidebar-tab {
  flex: 1;
  height: 34px;
  padding: 0 4px;
  font-size: 12px;
  font-family: inherit;
  color: var(--text-secondary);
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  cursor: pointer;
}

.sidebar-tab.active {
  color: var(--primary);
  border-bottom-color: var(--primary);
}

.sidebar-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}

.sidebar-empty {
  padding: 24px 8px;
  text-align: center;
  font-size: 12px;
  color: var(--text-secondary);
}

.list-item {
  padding: 10px;
  margin-bottom: 6px;
  border: 1px solid transparent;
  border-radius: 8px;
  cursor: pointer;
}

.list-item:hover {
  background: var(--background);
}

.list-item.active {
  background: var(--background);
  border-color: var(--primary);
}

.list-item-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.list-item-meta {
  margin-top: 4px;
  font-size: 11px;
  color: var(--text-secondary);
}

.list-item-actions {
  display: flex;
  gap: 8px;
  margin-top: 6px;
}

.list-item-actions button {
  padding: 0;
  font-size: 11px;
  font-family: inherit;
  color: var(--primary);
  background: transparent;
  border: none;
  cursor: pointer;
}

.list-item-actions button:hover {
  text-decoration: underline;
}

/* ==================== Right preview ==================== */

.main-area {
  flex: 1;
  min-width: 0;
}

.main-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.page-title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: var(--text);
}

.page-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.main-header-actions {
  display: flex;
  gap: 10px;
}

.design-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 14px;
  margin-bottom: 16px;
  background: var(--surface);
  border: 1px solid var(--border-light);
  border-radius: 8px;
}

.summary-chip {
  font-size: 12px;
  color: var(--text);
}

.summary-chip b {
  color: var(--text-secondary);
  font-weight: 500;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 16px;
  padding: 16px 20px;
  background: var(--surface);
  border: 1px solid var(--border-light);
  border-radius: 10px;
  margin-bottom: 20px;
}

.toolbar-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.toolbar-actions {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  margin-left: auto;
}

.form-select,
.form-input {
  width: 180px;
  height: 32px;
  padding: 0 10px;
  font-size: 13px;
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--border-light);
  border-radius: 6px;
  outline: none;
  box-sizing: border-box;
  font-family: inherit;
  transition: border-color 0.2s;
}

.form-select:focus,
.form-input:focus {
  border-color: var(--primary);
}

.form-select--sm {
  width: 120px;
}

.form-input--sm {
  width: 140px;
}

.form-select:disabled,
.form-input:disabled {
  background: var(--background);
  color: var(--text-secondary);
  cursor: not-allowed;
}

.form-textarea {
  height: auto;
  padding: 8px 10px;
  resize: vertical;
}

.form-multiselect {
  width: 100%;
  height: auto;
}

.btn {
  height: 32px;
  padding: 0 16px;
  font-size: 13px;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-family: inherit;
  transition: opacity 0.2s;
}

.btn-sm {
  height: 28px;
  padding: 0 12px;
  font-size: 12px;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary {
  background: var(--primary);
  color: var(--text);
}

.btn-primary:hover:not(:disabled) {
  opacity: 0.9;
}

.btn-secondary {
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border-light);
}

.btn-secondary:hover:not(:disabled) {
  border-color: var(--primary);
  color: var(--primary);
}

.tag {
  display: inline-block;
  padding: 2px 10px;
  font-size: 12px;
  border-radius: 12px;
  line-height: 18px;
}

.tag--success {
  background: var(--status-success);
  color: var(--text);
}

.tag--error {
  background: var(--status-error);
  color: var(--text);
}

.tag--default {
  background: var(--background);
  color: var(--text-secondary);
}

.report-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  padding: 12px 16px;
  background: var(--surface);
  border: 1px solid var(--border-light);
  border-radius: 8px;
  margin-bottom: 16px;
  font-size: 13px;
}

.meta-item {
  display: flex;
  gap: 6px;
}

.meta-label {
  color: var(--text-secondary);
}

.meta-value {
  color: var(--text);
  font-weight: 500;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 14px;
  margin-bottom: 24px;
}

.summary-card {
  padding: 16px 20px;
  background: var(--surface);
  border: 1px solid var(--border-light);
  border-radius: 10px;
}

.summary-label {
  font-size: 12px;
  color: var(--text-secondary);
  margin-bottom: 8px;
}

.summary-value {
  font-size: 26px;
  font-weight: 700;
  color: var(--text);
}

.summary-value--online {
  color: var(--status-success);
}

.summary-value--offline {
  color: var(--text-secondary);
}

.summary-value--alarm {
  color: var(--status-error);
}

.section-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
  margin: 20px 0 12px;
}

.charts-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-bottom: 20px;
}

.chart-card {
  background: var(--surface);
  border: 1px solid var(--border-light);
  border-radius: 10px;
  overflow: hidden;
}

.chart-card.full-width {
  grid-column: 1 / -1;
}

.chart-card-header {
  padding: 14px 20px;
  border-bottom: 1px solid var(--background);
}

.chart-card-header h3 {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  margin: 0;
}

.chart-body {
  padding: 12px;
}

.items-table-wrap {
  background: var(--surface);
  border: 1px solid var(--border-light);
  border-radius: 10px;
  overflow: hidden;
}

.items-table {
  width: 100%;
  border-collapse: collapse;
}

.items-table th,
.items-table td {
  padding: 10px 16px;
  text-align: left;
  border-bottom: 1px solid var(--background);
  font-size: 13px;
}

.items-table th {
  background: var(--background);
  color: var(--text-secondary);
  font-weight: 600;
}

.items-table td {
  color: var(--text);
}

.items-table tbody tr:last-child td {
  border-bottom: none;
}

.empty-state {
  padding: 60px 0;
  text-align: center;
  color: var(--text-secondary);
  font-size: 14px;
}

/* ==================== Designer dialog ==================== */

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.45);
}

.modal {
  display: flex;
  flex-direction: column;
  width: 520px;
  max-height: 88vh;
  background: var(--surface);
  border: 1px solid var(--border-light);
  border-radius: 10px;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.2);
}

.modal-lg {
  width: 720px;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  border-bottom: 1px solid var(--border-light);
}

.modal-header h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--text);
}

.modal-close {
  width: 26px;
  height: 26px;
  font-size: 20px;
  line-height: 1;
  color: var(--text-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
}

.modal-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px 20px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 20px;
  border-top: 1px solid var(--border-light);
}

.form-error {
  margin-bottom: 12px;
  padding: 8px 12px;
  font-size: 12px;
  color: var(--status-error);
  background: var(--background);
  border-radius: 6px;
}

.form-section {
  margin-bottom: 20px;
}

.form-section h3 {
  margin: 0 0 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.form-field--full {
  grid-column: 1 / -1;
}

.form-field > span {
  font-size: 12px;
  color: var(--text-secondary);
}

.form-field .form-select,
.form-field .form-input {
  width: 100%;
}

.checkbox-field {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text);
}

.tag-picker {
  margin-top: 12px;
  padding: 10px;
  background: var(--background);
  border-radius: 8px;
}

.tag-picker-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.tag-picker-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 12px;
  max-height: 160px;
  overflow-y: auto;
}

.picker-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text);
  cursor: pointer;
}

.picker-item small {
  margin-left: auto;
  color: var(--text-secondary);
  font-size: 11px;
}

.picker-empty {
  grid-column: 1 / -1;
  padding: 16px 0;
  text-align: center;
  font-size: 12px;
  color: var(--text-secondary);
}

.column-rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.column-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.column-row .form-input {
  flex: 1;
  min-width: 0;
}

@media (max-width: 900px) {
  .reports-layout {
    flex-direction: column;
  }

  .sidebar {
    width: 100%;
    flex: none;
    max-height: 320px;
  }

  .charts-grid {
    grid-template-columns: 1fr;
  }

  .modal-lg {
    width: 100%;
  }
}
</style>
