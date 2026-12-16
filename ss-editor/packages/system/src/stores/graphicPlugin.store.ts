// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { GraphicFactory, i18n } from '@scada-editor/core';
import {
  isGraphicPluginEnabled,
  reloadGraphicPluginState,
  setGraphicPluginEnabled,
  toggleGraphicPlugin,
} from '@scada-editor/shared';

export type GraphicPluginSource = 'builtin' | 'directory';

export interface GraphicPluginItem {
  type: string;
  name: string;
  category: string;
  version: string;
  source: GraphicPluginSource;
  icon?: string;
  url?: string;
}

interface RegistryEntry {
  type: string;
  category?: string;
  label?: string;
  labelEn?: string;
  version?: string;
  icon?: string;
  url?: string;
}

export function getGraphicPluginRegistryUrl(): string {
  const base = import.meta.env.VITE_PLUGIN_REGISTRY_URL || '/plugins';
  return `${String(base).replace(/\/$/, '')}/registry.json`;
}

async function fetchRegistryEntries(): Promise<RegistryEntry[]> {
  if (typeof fetch !== 'function') return [];
  try {
    const response = await fetch(getGraphicPluginRegistryUrl());
    if (!response.ok) return [];
    const data = await response.json();
    const entries = data?.entries;
    return Array.isArray(entries) ? entries.filter((e: any) => e && typeof e.type === 'string') : [];
  } catch {
    return [];
  }
}

export const useGraphicPluginStore = defineStore('graphicPlugin', () => {
  const plugins = ref<GraphicPluginItem[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  const categories = computed(() => {
    const set = new Set<string>();
    plugins.value.forEach((plugin) => {
      if (plugin.category) set.add(plugin.category);
    });
    return Array.from(set).sort();
  });

  const enabledCount = computed(() => plugins.value.filter((plugin) => isGraphicPluginEnabled(plugin.type)).length);
  const disabledCount = computed(() => plugins.value.length - enabledCount.value);

  async function fetchGraphicPlugins() {
    loading.value = true;
    error.value = null;
    try {
      reloadGraphicPluginState();
      const merged = new Map<string, GraphicPluginItem>();

      for (const info of GraphicFactory.getGraphicTypes()) {
        merged.set(info.type, {
          type: info.type,
          name: info.name || info.type,
          category: info.category || 'basic',
          version: info.version || '0.0.0',
          source: 'builtin',
        });
      }

      const registryEntries = await fetchRegistryEntries();
      for (const entry of registryEntries) {
        const existing = merged.get(entry.type);
        if (existing) {
          existing.source = 'directory';
          if (entry.category) existing.category = entry.category;
          if (entry.version) existing.version = entry.version;
          if (entry.icon) existing.icon = entry.icon;
          if (entry.url) existing.url = entry.url;
        } else {
          merged.set(entry.type, {
            type: entry.type,
            name: entry.labelEn || entry.label || entry.type,
            category: entry.category || 'basic',
            version: entry.version || '0.0.0',
            source: 'directory',
            icon: entry.icon,
            url: entry.url,
          });
        }
      }

      plugins.value = Array.from(merged.values()).sort((a, b) => a.type.localeCompare(b.type));
    } catch (e: any) {
      error.value = e?.message || i18n.global.t('system.graphicPlugins.loadFailed');
    } finally {
      loading.value = false;
    }
  }

  function isEnabled(type: string): boolean {
    return isGraphicPluginEnabled(type);
  }

  function setEnabled(type: string, enabled: boolean): boolean {
    return setGraphicPluginEnabled(type, enabled);
  }

  function toggleEnabled(type: string): boolean {
    return toggleGraphicPlugin(type);
  }

  function clearError() {
    error.value = null;
  }

  return {
    plugins,
    loading,
    error,
    categories,
    enabledCount,
    disabledCount,
    fetchGraphicPlugins,
    isEnabled,
    setEnabled,
    toggleEnabled,
    clearError,
  };
});
