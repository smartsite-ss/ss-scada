<template>
  <div class="graphic-plugin-list">
    <div class="page-header">
      <div class="header-left">
        <h1 class="page-title">
          {{ t('system.graphicPlugins.title') }}
        </h1>
        <span
          v-if="!store.loading"
          class="plugin-count"
        >{{ t('system.graphicPlugins.count', { count: store.plugins.length }) }}</span>
      </div>
      <div class="header-actions">
        <button
          class="sys-btn sys-btn-secondary refresh-btn"
          :disabled="store.loading"
          @click="store.fetchGraphicPlugins()"
        >
          {{ t('system.graphicPlugins.refresh') }}
        </button>
      </div>
    </div>

    <div class="summary-bar">
      <span class="summary-item summary-total">{{ t('system.graphicPlugins.total') }}: {{ store.plugins.length }}</span>
      <span class="summary-item summary-enabled">{{ t('system.graphicPlugins.enabledCount') }}: {{ store.enabledCount }}</span>
      <span class="summary-item summary-disabled">{{ t('system.graphicPlugins.disabledCount') }}: {{ store.disabledCount }}</span>
    </div>

    <div class="filter-bar">
      <div class="filter-group">
        <input
          v-model="search"
          class="filter-input search-input"
          type="text"
          :placeholder="t('system.graphicPlugins.searchPlaceholder')"
        >
      </div>
      <div class="filter-group">
        <select v-model="categoryFilter" class="filter-select category-select">
          <option value="">
            {{ t('system.graphicPlugins.allCategories') }}
          </option>
          <option
            v-for="cat in store.categories"
            :key="cat"
            :value="cat"
          >
            {{ cat }}
          </option>
        </select>
      </div>
    </div>

    <div
      v-if="store.loading"
      class="loading-state"
    >
      {{ t('system.graphicPlugins.loading') }}
    </div>

    <div
      v-else-if="store.error"
      class="error-state"
    >
      <p>{{ store.error }}</p>
      <button
        class="sys-btn sys-btn-secondary"
        @click="store.fetchGraphicPlugins()"
      >
        {{ t('system.graphicPlugins.retry') }}
      </button>
    </div>

    <div
      v-else-if="filteredPlugins.length === 0"
      class="empty-state"
    >
      <p>{{ t('system.graphicPlugins.empty') }}</p>
    </div>

    <div
      v-else
      class="plugin-grid"
    >
      <div
        v-for="plugin in filteredPlugins"
        :key="plugin.type"
        class="plugin-card"
        :class="{ disabled: !store.isEnabled(plugin.type) }"
        :data-type="plugin.type"
      >
        <div class="card-header">
          <div class="card-title-row">
            <h3 class="card-title">
              {{ plugin.name || plugin.type }}
            </h3>
            <span class="version-badge">{{ plugin.version }}</span>
          </div>
          <span
            class="status-badge"
            :class="store.isEnabled(plugin.type) ? 'status-enabled' : 'status-disabled'"
          >
            {{ store.isEnabled(plugin.type) ? t('system.graphicPlugins.enabled') : t('system.graphicPlugins.disabled') }}
          </span>
        </div>

        <div class="card-body">
          <div class="card-info">
            <span class="info-label">{{ t('system.graphicPlugins.type') }}</span>
            <code class="info-value">{{ plugin.type }}</code>
          </div>
          <div class="card-info">
            <span class="info-label">{{ t('system.graphicPlugins.category') }}</span>
            <span class="tag category-tag">{{ plugin.category }}</span>
          </div>
          <div class="card-info">
            <span class="info-label">{{ t('system.graphicPlugins.source') }}</span>
            <span class="tag source-tag">
              {{ plugin.source === 'directory' ? t('system.graphicPlugins.sourceDirectory') : t('system.graphicPlugins.sourceBuiltin') }}
            </span>
          </div>
        </div>

        <div class="card-actions">
          <button
            class="sys-btn toggle-btn"
            :class="store.isEnabled(plugin.type) ? 'sys-btn-secondary' : 'sys-btn-primary'"
            @click="handleToggle(plugin.type)"
          >
            {{ store.isEnabled(plugin.type) ? t('system.graphicPlugins.disable') : t('system.graphicPlugins.enable') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGraphicPluginStore } from '../../stores/graphicPlugin.store';

const { t } = useI18n();
const store = useGraphicPluginStore();
const search = ref('');
const categoryFilter = ref('');

const filteredPlugins = computed(() => {
  const keyword = search.value.trim().toLowerCase();
  return store.plugins.filter((plugin) => {
    if (categoryFilter.value && plugin.category !== categoryFilter.value) return false;
    if (!keyword) return true;
    const haystack = `${plugin.name} ${plugin.type} ${plugin.category}`.toLowerCase();
    return haystack.includes(keyword);
  });
});

function handleToggle(type: string) {
  store.toggleEnabled(type);
}

onMounted(() => {
  store.fetchGraphicPlugins();
});
</script>

<style scoped>
.graphic-plugin-list {
  padding: 24px;
  height: 100%;
  overflow-y: auto;
  color: var(--text);
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  gap: 16px;
}

.header-left {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.page-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--text);
}

.plugin-count {
  font-size: 13px;
  color: var(--text-secondary);
}

.header-actions {
  display: flex;
  gap: 8px;
}

.summary-bar {
  display: flex;
  gap: 20px;
  padding: 12px 16px;
  margin-bottom: 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  font-size: 13px;
  color: var(--text-secondary);
}

.summary-enabled {
  color: var(--success, #22c55e);
}

.summary-disabled {
  color: var(--text-secondary);
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}

.filter-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.filter-input,
.filter-select {
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  min-width: 180px;
}

.filter-input:focus,
.filter-select:focus {
  outline: none;
  border-color: var(--primary, #3b82f6);
}

.loading-state,
.empty-state,
.error-state {
  padding: 48px 16px;
  text-align: center;
  color: var(--text-secondary);
  font-size: 14px;
}

.error-state p {
  color: var(--danger, #ef4444);
  margin-bottom: 12px;
}

.plugin-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}

.plugin-card {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 16px;
  transition: border-color 0.2s ease, opacity 0.2s ease;
}

.plugin-card.disabled {
  opacity: 0.65;
}

.card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.card-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.version-badge {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--surface-hover, rgba(148, 163, 184, 0.15));
  color: var(--text-secondary);
}

.status-badge {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 10px;
  white-space: nowrap;
}

.status-enabled {
  color: var(--success, #22c55e);
  background: rgba(34, 197, 94, 0.12);
}

.status-disabled {
  color: var(--text-secondary);
  background: rgba(148, 163, 184, 0.15);
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
}

.card-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
}

.info-label {
  color: var(--text-secondary);
}

.info-value {
  font-family: monospace;
  color: var(--text);
}

.tag {
  padding: 1px 8px;
  border-radius: 4px;
  background: var(--surface-hover, rgba(148, 163, 184, 0.15));
  color: var(--text-secondary);
  font-size: 12px;
}

.card-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: auto;
}

.sys-btn {
  padding: 6px 14px;
  border-radius: 6px;
  border: 1px solid var(--border);
  cursor: pointer;
  font-size: 13px;
  background: var(--surface);
  color: var(--text);
}

.sys-btn-primary {
  background: var(--primary, #3b82f6);
  border-color: var(--primary, #3b82f6);
  color: #fff;
}

.sys-btn-secondary:hover {
  border-color: var(--primary, #3b82f6);
}

.sys-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
