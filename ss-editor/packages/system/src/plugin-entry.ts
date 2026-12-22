// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com
//
// Narrow entry for directory (deployMode=directory) plugins.
//
// Building plugins against the public barrel `@scada-editor/system` inlined the
// whole system package (40+ views, echarts, leaflet, monaco loader, ...) into
// every single plugin bundle (~3.1 MB each). The plugin build aliases
// `@scada-editor/system` to this file so only the runtime helpers plugins
// actually use are pulled in.
//
// Keep in sync with what packages/plugins/{electric,industrial,mines,3d,svg}
// import from '@scada-editor/system'.

export { default as TagBindingEditor } from './components/tag-variable/TagBindingEditor.vue';
export { useTagBinding } from './composables/useTagBinding';
export type { TagBindingMode, TagBindingItem, TagBindingOptions } from './composables/useTagBinding';
export { useTagValue } from './composables/useTagValue';
export type { TagValueProps } from './composables/useTagValue';
export { dataQueryApi } from './api/modules/data-query.api';
export { galleryApi } from './api/modules/gallery.api';
export { eventLogApi } from './api/modules/eventLog.api';
export { useProjectStore } from './stores/project.store';
export { useWsStore } from './stores/ws.store';
export type { EventLogItem, EventLogQueryParams, EventLogStatus, SubscriberRecord } from './api/types/api';