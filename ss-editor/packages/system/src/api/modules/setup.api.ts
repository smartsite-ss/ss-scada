// Copyright (c) 2025 Smart Site Team
// Unified setup wizard facade — aggregates the three initialization steps.
import client from '../client';
import type { ApiResponse } from '../types/api';
import type { CreateProjectDto } from './project.api';
import type { InfluxSetupStatus, InfluxHealthStatus } from './base-services.api';

export interface SetupStepStatus {
  project: boolean;
  storage: boolean;
  menu: boolean;
}

function unwrap<T>(res: ApiResponse<T> | T): T {
  const obj = res as any;
  return obj?.data !== undefined && obj?.code !== undefined ? obj.data : (res as T);
}

export const setupApi = {
  async getStatus(): Promise<SetupStepStatus> {
    const [projects, influx, health, menus] = await Promise.all([
      client.get('/projects', { params: { page: 1, pageSize: 1, includeDisabled: true } }),
      client.get('/base-services/influxdb/setup/status'),
      client.get('/base-services/influxdb/health'),
      client.get('/system/menu/'),
    ]);
    const projectList = unwrap<any>(projects.data);
    const influxStatus = unwrap<InfluxSetupStatus>(influx.data);
    const healthStatus = unwrap<InfluxHealthStatus>(health.data);
    const menuList = unwrap<any>(menus.data);
    const items = Array.isArray(projectList) ? projectList : (projectList?.items ?? projectList?.list ?? []);
    return {
      project: items.length > 0,
      storage: Boolean(influxStatus?.initialized && influxStatus?.tokenConfigured) && healthStatus?.status === 'healthy',
      menu: Array.isArray(menuList) && menuList.length > 0,
    };
  },

  async createProject(dto: CreateProjectDto): Promise<any> {
    const res = await client.post('/projects', dto);
    return unwrap<any>(res.data);
  },

  async setupStorage(): Promise<void> {
    const status = unwrap<InfluxSetupStatus>((await client.get('/base-services/influxdb/setup/status')).data);
    if (!status?.initialized || !status?.tokenConfigured) {
      await client.post('/base-services/influxdb/setup');
    }
    await client.post('/base-services/influxdb/project-buckets/ensure');
  },

  async setupMenu(): Promise<void> {
    await client.post('/system/menu/ensure');
  },
};
