// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 *  Fallback schema creation: fill in any global-database tables/indexes not covered by migrations.
 *
 *  Matches InitialSchema (same-source dump) as a double safety net: even if future migrations are not run or partially fail,
 *  the service can still guarantee all tables/indexes exist at startup.
 *  Uses IF NOT EXISTS throughout, so it is naturally idempotent and has zero impact on existing databases.
 */
export class EnsureGlobalSchema1701200000000 implements MigrationInterface {
  name = 'EnsureGlobalSchema1701200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "alm_alarm_groups" ("id" varchar PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "description" text, "parent_id" varchar, "project_id" varchar NOT NULL, "sort_order" integer NOT NULL DEFAULT (0), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "FK_4f58332ffc30a8fb5c625fd8e78" FOREIGN KEY ("parent_id") REFERENCES "alm_alarm_groups" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "alm_alarm_records" ("id" varchar PRIMARY KEY NOT NULL, "ruleId" varchar, "message" varchar NOT NULL, "triggerValue" varchar(50) NOT NULL, "level" varchar(20) NOT NULL, "status" varchar(20) NOT NULL DEFAULT ('active'), "acknowledgedAt" datetime, "acknowledgedBy" varchar(36), "clearedAt" datetime, "clearedBy" varchar(36), "projectId" varchar(36) NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "shelvedAt" datetime, "shelvedBy" varchar(36), "shelveReason" text, "deviceId" varchar(36), "deviceName" varchar(100), "tagId" varchar(36), "tagName" varchar(100), "shelvedUntil" datetime, "preShelveStatus" varchar(20), "alarmType" varchar(30) NOT NULL DEFAULT ('data'), "dispositionType" varchar(50) NOT NULL DEFAULT ('alarm.triggered'), "isActive" boolean NOT NULL DEFAULT (1), "clearReason" varchar(20) NOT NULL DEFAULT ('manual'), "recoveredAt" datetime, "recoveredValue" varchar(50), CONSTRAINT "FK_3d6fe731cfa4de5d08ef5cf7aa9" FOREIGN KEY ("ruleId") REFERENCES "alm_alarm_rules" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "alm_alarm_rules" ("id" varchar PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "description" text, "level" varchar(20) NOT NULL DEFAULT ('warning'), "condition" varchar(20) NOT NULL, "conditionValue" text NOT NULL, "enabled" boolean NOT NULL DEFAULT (1), "projectId" varchar(36) NOT NULL, "tagId" varchar NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "debounceMs" integer NOT NULL DEFAULT (5000), "debounceCount" integer NOT NULL DEFAULT (0), "alarmType" varchar(30) NOT NULL DEFAULT ('data'), "autoClear" boolean NOT NULL DEFAULT (1), "notifyChannels" text DEFAULT ('["sound","popup"]'), CONSTRAINT "FK_724633998d9dac5ff5342057028" FOREIGN KEY ("tagId") REFERENCES "dev_data_tags" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "data_data_point_cache" ("tagId" varchar PRIMARY KEY NOT NULL, "deviceId" varchar NOT NULL, "projectId" varchar NOT NULL, "value" decimal, "quality" varchar NOT NULL DEFAULT ('unknown'), "metadata" text, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "data_historical_data" ("id" varchar PRIMARY KEY NOT NULL, "tagId" varchar NOT NULL, "numericValue" decimal(20,6), "stringValue" text, "booleanValue" boolean, "metadata" text, "timestamp" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "FK_ad451476a24ae3b54d422c499ed" FOREIGN KEY ("tagId") REFERENCES "dev_data_tags" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "dev_data_tags" ("id" varchar PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "address" varchar NOT NULL, "dataType" varchar(20) NOT NULL DEFAULT ('float32'), "config" text, "scale" decimal(10,2), "offset" decimal(10,2), "scanRate" integer NOT NULL DEFAULT (1000), "enabled" boolean NOT NULL DEFAULT (1), "description" varchar(50), "unit" varchar(50), "decimalPlaces" integer, "minValue" double, "maxValue" double, "projectId" varchar(36) NOT NULL, "displayFormat" varchar(20) DEFAULT ('%.2f'), "engMinValue" double, "engMaxValue" double, "timeout" integer DEFAULT (5000), "retryCount" integer DEFAULT (3), "deadbandMode" varchar(20) NOT NULL DEFAULT ('none'), "deadbandValue" double, "deadbandPercent" double, "deadbandTime" integer, "conversionType" varchar(20) NOT NULL DEFAULT ('none'), "conversionConfig" text, "alarmHighHigh" double, "alarmHigh" double, "alarmLow" double, "alarmLowLow" double, "alarmDeviation" double, "alarmEnabled" boolean NOT NULL DEFAULT (1), "qualityCheckEnabled" boolean NOT NULL DEFAULT (0), "maxAge" integer, "archiveEnabled" boolean NOT NULL DEFAULT (0), "archiveInterval" integer, "archiveDeadband" double, "retentionDays" integer, "priority" integer NOT NULL DEFAULT (0), "group_id" varchar, "category" varchar, "tags" text, "simulation_enabled" boolean NOT NULL DEFAULT (0), "simulation_config" text, "deviceId" varchar NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "direction" varchar(20) NOT NULL DEFAULT ('read'), "template_variable_guid" varchar(36))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "dev_device_groups" ("id" varchar PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "description" text, "parent_id" varchar, "sortOrder" integer NOT NULL DEFAULT (0), "parentId" varchar, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "projectId" varchar(36) NOT NULL, CONSTRAINT "FK_32310b7d97b0818ecba4be1f99b" FOREIGN KEY ("parentId") REFERENCES "dev_device_groups" ("id") ON DELETE SET NULL ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "dev_device_status_log" ("id" varchar PRIMARY KEY NOT NULL, "device_id" varchar(36) NOT NULL, "from_status" varchar(20), "to_status" varchar(20) NOT NULL, "reason" text, "error_message" text, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "projectId" varchar(36) NOT NULL)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "dev_device_tag_templates" ("id" varchar PRIMARY KEY NOT NULL, "project_id" varchar NOT NULL, "name" varchar(128) NOT NULL, "description" text, "device_type" varchar(30) NOT NULL, "version" varchar(20) NOT NULL DEFAULT ('1.0'), "status" varchar(20) NOT NULL DEFAULT ('draft'), "is_default" boolean NOT NULL DEFAULT (0), "variables" text NOT NULL DEFAULT ('[]'), "author_id" varchar(36) NOT NULL, "tags" text NOT NULL DEFAULT ('[]'), "linked_devices" integer NOT NULL DEFAULT (0), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "dev_devices" ("id" varchar PRIMARY KEY NOT NULL, "nameAlias" varchar(128), "description" text, "type" varchar(30) NOT NULL, "config" text, "status" varchar(20) NOT NULL DEFAULT ('offline'), "projectId" varchar(36) NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "last_online_at" datetime, "error_count" integer NOT NULL DEFAULT (0), "last_error_at" datetime, "last_error_msg" text, "template_id" varchar(36), "template_version" varchar(20), "template_applied_at" datetime, "connection" text, "group_id" varchar(36), "driver" varchar(30), "scan_rate" integer DEFAULT (1000), "offline_period" integer DEFAULT (30000), "last_data_at" datetime, "updated_by" varchar(64), "last_offline_at" datetime, "device_code" varchar(64), "device_name" varchar NOT NULL, CONSTRAINT "UQ_7a23b80076e27329824e4ed2683" UNIQUE ("projectId", "device_code"))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "dev_tag_groups" ("id" varchar PRIMARY KEY NOT NULL, "project_id" varchar NOT NULL, "name" varchar NOT NULL, "parent_id" varchar, "sort_order" integer NOT NULL DEFAULT (0), "created_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "FK_32e1f8f2b2bb808495fa96336b5" FOREIGN KEY ("parent_id") REFERENCES "dev_tag_groups" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "dev_tag_latest_values" ("tagId" varchar PRIMARY KEY NOT NULL, "device_id" varchar NOT NULL, "value" text, "quality" varchar(20) NOT NULL DEFAULT ('good'), "timestamp" datetime NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "evt_event_log" ("id" varchar PRIMARY KEY NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "eventType" varchar(64) NOT NULL, "project_id" varchar(36), "payload" text NOT NULL, "emitted_by" varchar(64), "source" varchar(20) NOT NULL DEFAULT ('rest_api'), "event_timestamp" datetime NOT NULL, "subscribers" text, "status" varchar(20) NOT NULL DEFAULT ('emitted'), "success_ratio" varchar(10), "errorMessage" text, "trace_id" varchar(36))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "prj_db_connections" ("id" varchar PRIMARY KEY NOT NULL, "projectId" varchar NOT NULL, "name" varchar NOT NULL, "dbType" varchar CHECK( "dbType" IN ('mysql','sqlite','oracle','postgresql','mssql') ) NOT NULL, "host" varchar, "port" integer, "database" varchar, "username" varchar, "password" varchar, "options" text, "enabled" boolean NOT NULL DEFAULT (1), "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "prj_pages" ("id" varchar PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "order" integer NOT NULL DEFAULT (0), "config" text, "graphics" text, "projectId" varchar NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "prj_script_audit" ("id" varchar PRIMARY KEY NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "projectId" varchar(36) NOT NULL, "action" varchar(20) NOT NULL, "scriptType" varchar(20) NOT NULL, "scriptId" varchar, "scriptName" varchar, "userId" varchar, "success" boolean NOT NULL DEFAULT (1), "errorMessage" text, "details" text)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "prj_script_executions" ("id" varchar PRIMARY KEY NOT NULL, "script_id" varchar NOT NULL, "trigger" varchar(20) NOT NULL, "status" varchar NOT NULL DEFAULT ('pending'), "result" text, "error" text, "durationMs" integer NOT NULL DEFAULT (0), "memoryUsedMb" integer NOT NULL DEFAULT (0), "startedAt" datetime, "finishedAt" datetime, "createdAt" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "prj_script_templates" ("id" varchar PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "description" text, "category" varchar(30) NOT NULL, "triggerType" varchar(20) NOT NULL, "triggerConfig" text, "code" text NOT NULL, "tags" text, "author" varchar, "version" varchar NOT NULL DEFAULT ('1.0.0'), "isBuiltin" boolean NOT NULL DEFAULT (0), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "prj_scripts" ("id" varchar PRIMARY KEY NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "projectId" varchar(36) NOT NULL, "name" varchar NOT NULL, "description" text, "code" text NOT NULL, "status" varchar(20) NOT NULL DEFAULT ('draft'), "triggerType" varchar(20) NOT NULL, "triggerConfig" text, "allowNetwork" boolean NOT NULL DEFAULT (0), "allowFileSystem" boolean NOT NULL DEFAULT (0), "timeoutMs" integer NOT NULL DEFAULT (5000), "memoryLimitMb" integer NOT NULL DEFAULT (128))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "projects" ("id" varchar PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "description" text, "config" text, "createdBy" varchar NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "FK_4fcfae511b4f6aaa67a8d325968" FOREIGN KEY ("createdBy") REFERENCES "users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_ai_conversations" ("id" varchar PRIMARY KEY NOT NULL, "title" varchar(200) NOT NULL DEFAULT ('新对话'), "project_id" varchar(64) NOT NULL, "user_id" varchar(36) NOT NULL, "task_type" varchar(32) NOT NULL DEFAULT ('chat'), "model" varchar(64), "message_count" integer NOT NULL DEFAULT (0), "total_tokens" integer NOT NULL DEFAULT (0), "archived" integer NOT NULL DEFAULT (0), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_ai_messages" ("id" varchar PRIMARY KEY NOT NULL, "conversation_id" varchar(36) NOT NULL, "role" varchar(16) NOT NULL, "content" text, "tool_calls" text, "tool_call_id" varchar(64), "tool_name" varchar(64), "tokens" integer NOT NULL DEFAULT (0), "seq" integer NOT NULL DEFAULT (0), "created_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_ai_prompt_versions" ("id" varchar PRIMARY KEY NOT NULL, "prompt_id" varchar(36) NOT NULL, "version" varchar(16) NOT NULL, "status" varchar(16) NOT NULL DEFAULT ('draft'), "system_prompt" text NOT NULL, "variables" text, "llmConfig" text, "changelog" varchar(512), "metrics" text, "created_by" varchar(36), "created_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_ai_prompts" ("id" varchar PRIMARY KEY NOT NULL, "key" varchar(64) NOT NULL, "name" varchar(128) NOT NULL, "task_type" varchar(32) NOT NULL DEFAULT ('chat'), "description" varchar(512), "active_version_id" varchar(36), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "UQ_dfa6621f61e6be7379014ac945d" UNIQUE ("key"))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_ai_providers" ("id" varchar PRIMARY KEY NOT NULL, "provider_id" varchar(32) NOT NULL, "name" varchar(64) NOT NULL, "api_key" text NOT NULL, "api_base" varchar(256) NOT NULL, "default_model" varchar(64) NOT NULL, "models" text NOT NULL DEFAULT ('[]'), "enabled" integer NOT NULL DEFAULT (1), "sort_order" integer NOT NULL DEFAULT (0), "config" text NOT NULL DEFAULT ('{}'), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_ai_usage_logs" ("id" varchar PRIMARY KEY NOT NULL, "provider_id" varchar(32) NOT NULL, "model" varchar(64) NOT NULL, "task_type" varchar(32) NOT NULL DEFAULT ('chat'), "user_id" varchar(36), "project_id" varchar(64), "conversation_id" varchar(36), "prompt_tokens" integer NOT NULL DEFAULT (0), "completion_tokens" integer NOT NULL DEFAULT (0), "total_tokens" integer NOT NULL DEFAULT (0), "estimated_cost" decimal(12,8) NOT NULL DEFAULT (0), "success" integer NOT NULL DEFAULT (1), "error_message" text, "latency_ms" integer, "created_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_audit_logs" ("id" varchar PRIMARY KEY NOT NULL, "action" varchar NOT NULL, "resource" varchar NOT NULL, "resourceId" varchar, "userId" varchar(36), "username" varchar, "ip" varchar, "userAgent" varchar, "details" text, "status" varchar NOT NULL DEFAULT ('success'), "createdAt" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_backup_logs" ("id" varchar PRIMARY KEY NOT NULL, "db_type" varchar(16) NOT NULL, "backup_type" varchar(16) NOT NULL, "project_name" varchar(128), "filename" varchar(256) NOT NULL, "file_path" varchar(512), "size_bytes" integer NOT NULL DEFAULT (0), "status" varchar(16) NOT NULL DEFAULT ('success'), "error_message" text, "backup_location" varchar(512), "triggered_by" varchar(64), "created_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_base_services" ("id" varchar PRIMARY KEY NOT NULL, "name" varchar(64) NOT NULL, "displayName" varchar(128) NOT NULL, "description" text, "binary_path" text, "start_args" text, "config_path" text, "log_dir" text, "data_dir" text, "process_name" varchar(128), "port" integer DEFAULT (0), "start_script" text, "stop_script" text, "enabled" boolean NOT NULL DEFAULT (1), "auto_start" boolean NOT NULL DEFAULT (0), "sort_order" integer NOT NULL DEFAULT (0), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), "process_guard" boolean NOT NULL DEFAULT (0))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_configs" ("id" varchar PRIMARY KEY NOT NULL, "key" varchar NOT NULL, "value" text NOT NULL, "description" varchar, "type" varchar NOT NULL DEFAULT ('string'), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "UQ_6a50affa3107776ab33bfe55a67" UNIQUE ("key"), CONSTRAINT "uq_sys_configs_key" UNIQUE ("key"))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_device_authorizations" ("id" varchar PRIMARY KEY NOT NULL, "role_id" varchar NOT NULL, "project_id" varchar NOT NULL, "device_id" varchar NOT NULL, "permission" varchar NOT NULL DEFAULT ('read'), "created_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "FK_2027e44f246f284c1b2aa6ee573" FOREIGN KEY ("role_id") REFERENCES "sys_roles" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_device_group_authorizations" ("id" varchar PRIMARY KEY NOT NULL, "role_id" varchar NOT NULL, "project_id" varchar NOT NULL, "group_id" varchar NOT NULL, "permission" varchar NOT NULL DEFAULT ('read'), "created_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "FK_f438d353ac0ba646fb8d8e26151" FOREIGN KEY ("role_id") REFERENCES "sys_roles" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_error_logs" ("id" varchar PRIMARY KEY NOT NULL, "level" varchar NOT NULL, "message" varchar NOT NULL, "stack" text, "context" varchar, "url" varchar, "method" varchar, "userId" varchar(36), "ip" varchar, "createdAt" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_events" ("id" varchar(64) PRIMARY KEY NOT NULL, "event_type" varchar(32) NOT NULL, "sub_type" varchar(32), "source" varchar(64), "metadata" text, "level" varchar(16) NOT NULL DEFAULT ('warning'), "message" text NOT NULL, "trigger_value" varchar(50), "status" varchar(20) NOT NULL DEFAULT ('active'), "is_active" boolean NOT NULL DEFAULT (1), "acknowledged" boolean NOT NULL DEFAULT (0), "acknowledged_at" datetime, "acknowledged_by" varchar(36), "clear_reason" varchar(20), "cleared_at" datetime, "cleared_by" varchar(36), "recovered_at" datetime, "recovered_value" varchar(50), "disposition_type" varchar(50) NOT NULL DEFAULT ('event.triggered'), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_menu_buttons" ("id" varchar(64) PRIMARY KEY NOT NULL, "menu_id" varchar(64) NOT NULL, "label_key" varchar(128) NOT NULL, "permission_code" varchar(64) NOT NULL, "sort_order" integer NOT NULL DEFAULT (0), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_menus" ("id" varchar(64) PRIMARY KEY NOT NULL, "parent_id" varchar(64), "label_key" varchar(128) NOT NULL, "path" varchar(256) NOT NULL DEFAULT (''), "icon" varchar(64) NOT NULL DEFAULT (''), "roles" text, "sort_order" integer NOT NULL DEFAULT (0), "is_detail" integer NOT NULL DEFAULT (0), "subsystem" varchar(64), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_operation_logs" ("id" varchar PRIMARY KEY NOT NULL, "action" varchar NOT NULL, "resource" varchar NOT NULL, "resourceId" varchar, "userId" varchar(36), "username" varchar, "ip" varchar, "userAgent" varchar, "details" text, "status" varchar NOT NULL DEFAULT ('success'), "createdAt" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_permission_audit_logs" ("id" varchar PRIMARY KEY NOT NULL, "operator_id" varchar NOT NULL, "operator_name" varchar NOT NULL, "action" varchar NOT NULL, "target_type" varchar NOT NULL, "target_id" varchar NOT NULL, "changes" text, "ip_address" varchar, "created_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_positions" ("id" varchar PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "code" varchar NOT NULL, "description" varchar NOT NULL DEFAULT (''), "sort_order" integer NOT NULL DEFAULT (0), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "UQ_b911bcd3c7c73d587e55602cb94" UNIQUE ("code"))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_project_authorizations" ("id" varchar PRIMARY KEY NOT NULL, "role_id" varchar NOT NULL, "project_id" varchar NOT NULL, "permission" varchar NOT NULL DEFAULT ('read'), "created_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "FK_ba1a3c996271df52bd060eec85b" FOREIGN KEY ("role_id") REFERENCES "sys_roles" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_roles" ("id" varchar PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "code" varchar NOT NULL, "description" varchar NOT NULL DEFAULT (''), "permissions" text NOT NULL DEFAULT ('[]'), "is_system" boolean NOT NULL DEFAULT (0), "sort_order" integer NOT NULL DEFAULT (0), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), "menu_ids" text NOT NULL DEFAULT ('[]'), CONSTRAINT "UQ_b9868384ff239284fee4e80d551" UNIQUE ("code"))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_scheduled_task_logs" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "task_id" varchar NOT NULL, "task_name" varchar, "trigger_source" varchar NOT NULL DEFAULT ('scheduled'), "started_at" datetime NOT NULL, "finished_at" datetime, "duration_ms" integer, "success" boolean NOT NULL DEFAULT (0), "error_message" text, "result" text, "created_at" datetime NOT NULL DEFAULT (datetime('now')))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_scheduled_tasks" ("task_id" varchar PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "module" varchar NOT NULL, "schedule_type" varchar NOT NULL, "schedule_value" varchar NOT NULL, "enabled" boolean NOT NULL DEFAULT (1), "params" text, "runtime_control" boolean NOT NULL DEFAULT (0), "managed" boolean NOT NULL DEFAULT (0), "last_run_at" text, "last_result" text, "next_run_at" text, "created_at" text NOT NULL, "updated_at" text NOT NULL)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_tag_authorizations" ("id" varchar PRIMARY KEY NOT NULL, "role_id" varchar NOT NULL, "project_id" varchar NOT NULL, "tag_id" varchar NOT NULL, "permission" varchar NOT NULL DEFAULT ('read'), "created_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "FK_7de04dc53966cc5e2ee4ea5cc49" FOREIGN KEY ("role_id") REFERENCES "sys_roles" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_trend_query_schemes" ("id" text PRIMARY KEY NOT NULL, "name" text NOT NULL, "project_id" text NOT NULL, "device_id" text NOT NULL, "tag_ids" text NOT NULL DEFAULT ('[]'), "start_time" text, "end_time" text, "interpolation_mode" text NOT NULL DEFAULT ('raw'), "interpolation_interval" integer NOT NULL DEFAULT (1000), "preset_range" text, "created_at" text NOT NULL DEFAULT (datetime('now')), "updated_at" text NOT NULL DEFAULT (datetime('now')), "created_by" text, "scene" text, "time_range_minutes" integer NOT NULL DEFAULT (60), "refresh_interval_sec" integer NOT NULL DEFAULT (5))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "sys_users" ("id" varchar PRIMARY KEY NOT NULL, "username" varchar NOT NULL, "password" varchar NOT NULL, "email" varchar NOT NULL, "displayName" varchar, "role" varchar(20) NOT NULL DEFAULT ('user'), "role_id" varchar, "position_id" varchar, "phone" varchar NOT NULL DEFAULT (''), "avatar" varchar NOT NULL DEFAULT (''), "isActive" boolean NOT NULL DEFAULT (1), "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "wechat_open_id" varchar, "wechat_union_id" varchar, "auth_provider" varchar(20) NOT NULL DEFAULT ('local'), "wechat_nickname" varchar, "wechat_avatar_url" varchar, "wechat_mp_open_id" varchar, CONSTRAINT "UQ_15aa7f690f0c720f7d5cccb2d83" UNIQUE ("wechat_open_id"), CONSTRAINT "UQ_466c22a61fbc6141d7b064cbed4" UNIQUE ("username"), CONSTRAINT "UQ_377c7f4fe0a3d7214878a09b6e6" UNIQUE ("email"), CONSTRAINT "UQ_7fcea0e411b17db28625c6db103" UNIQUE ("wechat_mp_open_id"), CONSTRAINT "FK_8189b01dccd18ead2ae023e957d" FOREIGN KEY ("role_id") REFERENCES "sys_roles" ("id") ON DELETE SET NULL ON UPDATE NO ACTION, CONSTRAINT "FK_a49d4c924a334459da712d750d4" FOREIGN KEY ("position_id") REFERENCES "sys_positions" ("id") ON DELETE SET NULL ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "user_tag_favorites" ("id" varchar PRIMARY KEY NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "projectId" varchar(36) NOT NULL, "user_id" varchar(36) NOT NULL, "tag_id" varchar(36) NOT NULL, "device_id" varchar(36) NOT NULL)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "wx_notification_preferences" ("id" varchar PRIMARY KEY NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "user_id" varchar NOT NULL, "alarm_notification_enabled" boolean NOT NULL DEFAULT (1), "minimum_alarm_level" varchar(20) NOT NULL DEFAULT ('info'))`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "wx_subscribe_authorizations" ("id" varchar PRIMARY KEY NOT NULL, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')), "user_id" varchar NOT NULL, "mp_open_id" varchar NOT NULL, "template_id" varchar NOT NULL, "authorization_status" varchar(20) NOT NULL DEFAULT ('reject'), "quota_remaining" integer NOT NULL DEFAULT (0), "authorized_at" datetime)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_0e198e4cebc625b89969abcfc3" ON "alm_alarm_records" ("isActive") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_0f85ab50c5aedc64a0cc0750b7" ON "evt_event_log" ("eventType", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_1572522e7e6f2016fde6653987" ON "alm_alarm_records" ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_2e5188bc212a96dc6076818b44" ON "sys_ai_usage_logs" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_2ea36978f4bb792d97a74a6670" ON "dev_devices" ("device_code") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_3294f93780f9815e1e318fd285" ON "evt_event_log" ("status", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_3d1a08469bb27599a527657ffc" ON "alm_alarm_records" ("acknowledgedAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_3d6fe731cfa4de5d08ef5cf7aa" ON "alm_alarm_records" ("ruleId") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_3e3bead625cf00a26b1a282919" ON "alm_alarm_records" ("level", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_46dd71dfa4499149f29a1545ff" ON "evt_event_log" ("trace_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_52220bb6912297a7577f652a05" ON "sys_ai_usage_logs" ("model") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_531244f9e202f20a40846b0835" ON "alm_alarm_records" ("alarmType") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_582404606f47380f000624c66e" ON "dev_devices" ("group_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_5d0358fe5a930ca956e43d6a6f" ON "alm_alarm_records" ("recoveredAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_6c4ffdec8d7f653dd997839984" ON "data_historical_data" ("timestamp") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_6e44f04a853c37cf520d3ef36f" ON "sys_events" ("event_type") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_75621eb28765a336401a35f3fc" ON "sys_events" ("level") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_7939c0981ec0b0a28c36dc4825" ON "user_tag_favorites" ("user_id", "projectId", "tag_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_7cf1b21efc03260eef266d8b57" ON "alm_alarm_records" ("dispositionType") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_815197891f19e36a1dc27ae221" ON "alm_alarm_records" ("projectId") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_93aabc2c874b3e22d39d80d944" ON "sys_ai_usage_logs" ("provider_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_a16c7f00685417624386d8155f" ON "evt_event_log" ("emitted_by", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_a97daa0d1d74fed9b5584e2e40" ON "alm_alarm_records" ("deviceId") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_aae71fbf0d2da3d7ae23c7f3dc" ON "dev_device_status_log" ("device_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_acfd1740dc3080c5c0b8bf869c" ON "alm_alarm_records" ("projectId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_aeba98b6233a755847d59bc2a2" ON "sys_events" ("is_active") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_c3d2f20d591299da8c312a0a72" ON "sys_events" ("created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_c8e4918ba49a7619988cac146a" ON "sys_ai_usage_logs" ("task_type") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_d2a6e9db9b0ba464827fd866c3" ON "alm_alarm_records" ("clearReason") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_d90c8d5ea7c06abfc043dd85cd" ON "wx_notification_preferences" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_e21333536f5db38740dccf6ef9" ON "evt_event_log" ("project_id", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_eb2a99f0295c77967a03f3cf5d" ON "wx_subscribe_authorizations" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ec970d79a974dfa15ae17e2d68" ON "wx_subscribe_authorizations" ("template_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_f1008980ae9ad2cbf796affdc7" ON "wx_subscribe_authorizations" ("mp_open_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_f5f90a3e1781538a9cd2741927" ON "sys_base_services" ("name") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_f7b6c1d48f8d0d44be965464c1" ON "data_historical_data" ("tagId", "timestamp") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_fe7a988a5f6ce91982e2b7b212" ON "sys_events" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_user_tag_favorites_user_project" ON "user_tag_favorites" ("user_id", "projectId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_user_tag_favorites_user_project_tag" ON "user_tag_favorites" ("user_id", "projectId", "tag_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "idx_da_role_device" ON "sys_device_authorizations" ("role_id", "project_id", "device_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "idx_dga_role_group" ON "sys_device_group_authorizations" ("role_id", "project_id", "group_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "idx_pa_role_project" ON "sys_project_authorizations" ("role_id", "project_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_pal_action" ON "sys_permission_audit_logs" ("action") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_pal_operator" ON "sys_permission_audit_logs" ("operator_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_pal_target" ON "sys_permission_audit_logs" ("target_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "idx_ta_role_tag" ON "sys_tag_authorizations" ("role_id", "project_id", "tag_id") `,
    );
  }

  public async down(): Promise<void> {
    // Fallback schema creation does not roll back (preserve user data)
  }
}
