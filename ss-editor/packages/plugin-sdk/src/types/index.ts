// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import type { Ref, Component } from 'vue';

export type { IPluginManifest } from './IPluginManifest';
export type { IPluginInstance } from './IPluginInstance';
export type { IRenderer } from './IRenderer';
export { SCHEMA_GROUP } from './PluginPropertySchema';
export type { PluginPropertySchema, PluginPropertySchemaField, SchemaMigration, PluginTestDefinition, SchemaField } from './PluginPropertySchema';
export { RenderBackend } from './RenderBackend';
export type { RenderBackendCategory } from './RenderBackend';
export { DeployMode } from './DeployMode';
export type { DeployModeType } from './DeployMode';
export type { Rect } from './Rect';
export { ColorUtils } from './ColorUtils';
export { DrawContext } from './DrawContext';
export type {
  PipeOptions,
  FlangeOptions,
  MetallicOptions,
  StatusLightOptions,
  GaugeArcOptions,
  NeedleOptions,
  ValveBodyOptions,
  TankBodyOptions,
  IndicatorRectOptions,
  TextOptions,
  DrawPipePathOptions,
} from './DrawContext';
export type { IPosition, ISize, IGeometry, IGraphicStyle, IGraphicConfig, IGraphicJSON, IEvent, IEventAction, IEventCondition, EventContext, IGraphicEvent, IDataValidation, IDataSource, IAnimation, IGraphicProps } from './IProperty';
export type { EventType, ActionType, ConditionOperator } from './IProperty';
export type { GraphicPropertyChanges, DataBindingPayload, IGraphic } from './IGraphic';
export type { IPage } from './IPage';
export type { IPageContext } from './IPageContext';
export type { QualityCode, QualityIndicator } from './QualityCode';
export { QUALITY_VISUAL_MAP } from './QualityCode';
export type {
  DataActionType,
  DataActionSetProperty,
  DataActionSetStyle,
  DataActionSetAnimation,
  DataActionTriggerAction,
  DataAction,
  AlarmRecord,
  PipelineResult,
  DataInputPayload,
} from './DataInputPayload';

// Canvas interaction options
export interface CanvasInteractionOptions {
  panX: Ref<number>;
  panY: Ref<number>;
  canvasWidth: Ref<number>;
  canvasHeight: Ref<number>;
  cursorStyle: Ref<string>;
  hoveredGraphicId: Ref<string>;
  graphicDecorators: Ref<Record<string, any>>;
  formatPainterManager?: import('@scada-editor/core').FormatPainterManager;
}

// Panel configuration
export interface PanelConfig {
  id: string;
  title: string;
  component: Component;
  position: 'left' | 'right' | 'bottom';
  defaultOpen?: boolean;
  icon?: string;
}

// Tool configuration
export interface ToolConfig {
  id: string;
  name: string;
  icon: string;
  component?: Component;
  onActivate?: () => void;
  onDeactivate?: () => void;
}

// UI plugin interface
export interface UIPlugin {
  name: string;
  install(context: any): void;
  components?: Record<string, Component>;
  panels?: PanelConfig[];
  tools?: ToolConfig[];
}
