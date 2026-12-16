// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { ref } from 'vue';

/** localStorage key storing the list of disabled graphic plugin types. */
export const GRAPHIC_PLUGIN_STATE_KEY = 'scada_graphic_plugin_disabled';

/** Window event dispatched whenever the graphic plugin state changes. */
export const GRAPHIC_PLUGIN_STATE_EVENT = 'scada:graphic-plugin-state-changed';

const disabledTypes = ref<string[]>([]);
let initialized = false;

function readDisabledFromStorage(): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(GRAPHIC_PLUGIN_STATE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function persistDisabled(types: string[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(GRAPHIC_PLUGIN_STATE_KEY, JSON.stringify(types));
    }
  } catch {
    // Ignore quota or security errors; state still applies in current session
  }
}

/** Initialize state from localStorage and keep it in sync across tabs. */
export function initGraphicPluginState(): void {
  if (initialized) return;
  initialized = true;
  disabledTypes.value = readDisabledFromStorage();
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', (event) => {
      if (event.key === GRAPHIC_PLUGIN_STATE_KEY) {
        disabledTypes.value = readDisabledFromStorage();
      }
    });
  }
}

/** Re-read the disabled list from localStorage. */
export function reloadGraphicPluginState(): void {
  disabledTypes.value = readDisabledFromStorage();
}

export function getDisabledGraphicPlugins(): string[] {
  initGraphicPluginState();
  return [...disabledTypes.value];
}

export function isGraphicPluginEnabled(type: string): boolean {
  initGraphicPluginState();
  return !disabledTypes.value.includes(type);
}

export function setGraphicPluginEnabled(type: string, enabled: boolean): boolean {
  initGraphicPluginState();
  const next = new Set(disabledTypes.value);
  if (enabled) {
    next.delete(type);
  } else {
    next.add(type);
  }
  const nextList = Array.from(next);
  disabledTypes.value = nextList;
  persistDisabled(nextList);
  if (
    typeof window !== 'undefined'
    && typeof window.dispatchEvent === 'function'
    && typeof CustomEvent !== 'undefined'
  ) {
    window.dispatchEvent(
      new CustomEvent(GRAPHIC_PLUGIN_STATE_EVENT, {
        detail: { type, enabled, disabled: nextList },
      })
    );
  }
  return enabled;
}

export function toggleGraphicPlugin(type: string): boolean {
  return setGraphicPluginEnabled(type, !isGraphicPluginEnabled(type));
}
