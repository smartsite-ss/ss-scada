// Copyright (c) 2025 Smart Site Team
// https://smartsite.top/
// Contact: zkxxa@qq.com, zcwebms@gmail.com

/**
 * WechatSubscribeMessageChannel unit tests (Module 10)
 *
 * Covers: skip when unconfigured / Mock quota deduction / preference-off filter /
 * level-threshold filter /
 *       per-user rate limit / real-mode successful quota deduction / 43101 quota reset
 */
import { httpRequest } from '../../../ai/http-client.util';
import { WechatSubscribeMessageChannel } from '../wechat-subscribe-message.channel';
import { WechatSubscribeAuthorization } from '../entities/wechat-subscribe-authorization.entity';
import { WechatNotificationPreference } from '../entities/wechat-notification-preference.entity';

jest.mock('../../../ai/http-client.util', () => ({
  httpRequest: jest.fn(),
}));

const mockedHttpRequest = httpRequest as jest.MockedFunction<typeof httpRequest>;

/** Back up and reset related env vars before each test case */
const ENV_KEYS = [
  'WECHAT_MOCK',
  'WECHAT_MP_APPID',
  'WECHAT_MP_SECRET',
  'WECHAT_SUBSCRIBE_TEMPLATE_ALARM',
  'WECHAT_SUBSCRIBE_TEMPLATE_FIELDS',
  'WECHAT_SUBSCRIBE_TEMPLATE_DEVICE_STATUS',
  'WECHAT_SUBSCRIBE_TEMPLATE_DEVICE_FIELDS',
  'WECHAT_SUBSCRIBE_RATE_LIMIT_PER_HOUR',
  'WECHAT_APPID',
  'WECHAT_SECRET',
];
const savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  mockedHttpRequest.mockReset();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function createAuthorization(
  overrides: Partial<WechatSubscribeAuthorization> = {},
): WechatSubscribeAuthorization {
  return {
    id: 'auth-1',
    userId: 'user-1',
    mpOpenId: 'openid-user-1',
    templateId: 'tpl-alarm',
    authorizationStatus: 'accept',
    quotaRemaining: 2,
    authorizedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as WechatSubscribeAuthorization;
}

function createRepos(options: {
  authorizations?: WechatSubscribeAuthorization[];
  preferences?: WechatNotificationPreference[];
}) {
  const authorizationRepo = {
    find: jest.fn().mockResolvedValue(options.authorizations ?? []),
    save: jest.fn().mockImplementation(async (entity: WechatSubscribeAuthorization) => entity),
  };
  const preferenceRepo = {
    find: jest.fn().mockResolvedValue(options.preferences ?? []),
  };
  return { authorizationRepo, preferenceRepo };
}

function createChannel(repos: ReturnType<typeof createRepos>): WechatSubscribeMessageChannel {
  return new WechatSubscribeMessageChannel(
    repos.authorizationRepo as any,
    repos.preferenceRepo as any,
  );
}

const basePayload = {
  title: '温度超限',
  message: '1号锅炉温度超过阈值',
  level: 'warning',
  timestamp: new Date('2026-03-15T08:30:00Z'),
};

const baseDeviceStatusPayload = {
  deviceName: 'Boiler No.1',
  status: 'offline',
  projectId: 'proj-1',
  timestamp: new Date('2026-03-15T08:30:00Z'),
};

describe('WechatSubscribeMessageChannel', () => {
  it('TC-SUB-001 skip sending when not configured (no template/credentials/non-Mock)', async () => {
    const repos = createRepos({ authorizations: [createAuthorization()] });
    const channel = createChannel(repos);

    expect(channel.isConfigured()).toBe(false);
    const result = await channel.notifySubscribedUsers(basePayload);

    expect(result).toBe(false);
    expect(repos.authorizationRepo.find).not.toHaveBeenCalled();
  });

  it('TC-SUB-002 Mock mode sends successfully and deducts the quota', async () => {
    process.env.WECHAT_MOCK = 'true';
    const authorization = createAuthorization({ quotaRemaining: 2 });
    const repos = createRepos({ authorizations: [authorization] });
    const channel = createChannel(repos);

    const result = await channel.notifySubscribedUsers(basePayload);

    expect(result).toBe(true);
    expect(repos.authorizationRepo.save).toHaveBeenCalledTimes(1);
    expect(authorization.quotaRemaining).toBe(1);
    expect(mockedHttpRequest).not.toHaveBeenCalled();
  });

  it('TC-SUB-003 skip the user when the notification preference is off', async () => {
    process.env.WECHAT_MOCK = 'true';
    const authorization = createAuthorization();
    const preference = {
      userId: 'user-1',
      alarmNotificationEnabled: false,
      minimumAlarmLevel: 'info',
    } as WechatNotificationPreference;
    const repos = createRepos({ authorizations: [authorization], preferences: [preference] });
    const channel = createChannel(repos);

    const result = await channel.notifySubscribedUsers(basePayload);

    expect(result).toBe(false);
    expect(repos.authorizationRepo.save).not.toHaveBeenCalled();
  });

  it('TC-SUB-004 skip when the alarm level is below the preference threshold; send when it reaches the threshold', async () => {
    process.env.WECHAT_MOCK = 'true';
    const authorization = createAuthorization({ quotaRemaining: 1 });
    const preference = {
      userId: 'user-1',
      alarmNotificationEnabled: true,
      minimumAlarmLevel: 'error',
    } as WechatNotificationPreference;
    const repos = createRepos({ authorizations: [authorization], preferences: [preference] });
    const channel = createChannel(repos);

    // warning < error threshold -> skip
    const skipped = await channel.notifySubscribedUsers(basePayload);
    expect(skipped).toBe(false);

    // critical >= error threshold -> send
    const sent = await channel.notifySubscribedUsers({ ...basePayload, level: 'critical' });
    expect(sent).toBe(true);
    expect(authorization.quotaRemaining).toBe(0);
  });

  it('TC-SUB-005 user rate limit: skip after exceeding the hourly cap', async () => {
    process.env.WECHAT_MOCK = 'true';
    process.env.WECHAT_SUBSCRIBE_RATE_LIMIT_PER_HOUR = '1';
    const authorization = createAuthorization({ quotaRemaining: 5 });
    const repos = createRepos({ authorizations: [authorization] });
    const channel = createChannel(repos);

    const first = await channel.notifySubscribedUsers(basePayload);
    const second = await channel.notifySubscribedUsers(basePayload);

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(authorization.quotaRemaining).toBe(4);
  });

  it('TC-SUB-006 real mode: fetch token then send successfully and deduct the quota', async () => {
    process.env.WECHAT_MP_APPID = 'wx-appid';
    process.env.WECHAT_MP_SECRET = 'wx-secret';
    process.env.WECHAT_SUBSCRIBE_TEMPLATE_ALARM = 'tpl-alarm';
    mockedHttpRequest
      .mockResolvedValueOnce({
        statusCode: 200,
        headers: {},
        body: JSON.stringify({ access_token: 'mock-token', expires_in: 7200 }),
      })
      .mockResolvedValueOnce({
        statusCode: 200,
        headers: {},
        body: JSON.stringify({ errcode: 0, errmsg: 'ok' }),
      });
    const authorization = createAuthorization({ quotaRemaining: 1 });
    const repos = createRepos({ authorizations: [authorization] });
    const channel = createChannel(repos);

    const result = await channel.notifySubscribedUsers(basePayload);

    expect(result).toBe(true);
    expect(authorization.quotaRemaining).toBe(0);
    expect(mockedHttpRequest).toHaveBeenCalledTimes(2);
    expect(mockedHttpRequest.mock.calls[0][0].url).toContain('cgi-bin/token');
    const sendRequest = mockedHttpRequest.mock.calls[1][0];
    expect(sendRequest.url).toContain('access_token=mock-token');
    const sendBody = JSON.parse(sendRequest.body as string);
    expect(sendBody.touser).toBe('openid-user-1');
    expect(sendBody.template_id).toBe('tpl-alarm');
    expect(sendBody.data.thing1.value).toBe('温度超限');
  });

  it('TC-SUB-007 real mode: 43101 (user rejected) clears the quota', async () => {
    process.env.WECHAT_MP_APPID = 'wx-appid';
    process.env.WECHAT_MP_SECRET = 'wx-secret';
    process.env.WECHAT_SUBSCRIBE_TEMPLATE_ALARM = 'tpl-alarm';
    mockedHttpRequest
      .mockResolvedValueOnce({
        statusCode: 200,
        headers: {},
        body: JSON.stringify({ access_token: 'mock-token', expires_in: 7200 }),
      })
      .mockResolvedValueOnce({
        statusCode: 200,
        headers: {},
        body: JSON.stringify({ errcode: 43101, errmsg: 'user refuse to accept message' }),
      });
    const authorization = createAuthorization({ quotaRemaining: 3 });
    const repos = createRepos({ authorizations: [authorization] });
    const channel = createChannel(repos);

    const result = await channel.notifySubscribedUsers(basePayload);

    expect(result).toBe(false);
    expect(authorization.quotaRemaining).toBe(0);
    expect(repos.authorizationRepo.save).toHaveBeenCalledTimes(1);
  });

  it('TC-SUB-008 skip sending when no authorization is available (quota is 0)', async () => {
    process.env.WECHAT_MOCK = 'true';
    const repos = createRepos({ authorizations: [] });
    const channel = createChannel(repos);

    const result = await channel.notifySubscribedUsers(basePayload);

    expect(result).toBe(false);
    expect(repos.preferenceRepo.find).not.toHaveBeenCalled();
  });

  it('TC-SUB-009 notification navigation: the jump page carries parameters when alarmRecordId is present (Phase 2, item 10 #7)', async () => {
    process.env.WECHAT_MP_APPID = 'wx-appid';
    process.env.WECHAT_MP_SECRET = 'wx-secret';
    process.env.WECHAT_SUBSCRIBE_TEMPLATE_ALARM = 'tpl-alarm';
    mockedHttpRequest
      .mockResolvedValueOnce({
        statusCode: 200,
        headers: {},
        body: JSON.stringify({ access_token: 'mock-token', expires_in: 7200 }),
      })
      .mockResolvedValueOnce({
        statusCode: 200,
        headers: {},
        body: JSON.stringify({ errcode: 0, errmsg: 'ok' }),
      })
      .mockResolvedValueOnce({
        statusCode: 200,
        headers: {},
        body: JSON.stringify({ errcode: 0, errmsg: 'ok' }),
      });
    // Quota 2 ensures both sends have authorization; same-instance token is cached, so the second send does not re-request token (calls: token=0, first=1, second=2)
    const authorization = createAuthorization({ quotaRemaining: 2 });
    const repos = createRepos({ authorizations: [authorization] });
    const channel = createChannel(repos);

    // No record ID: keep the original landing page; with record ID: attach params so the mini-program jumps straight to the detail page
    await channel.notifySubscribedUsers(basePayload);
    await channel.notifySubscribedUsers({ ...basePayload, alarmRecordId: 'alarm-record-1' });

    expect(mockedHttpRequest).toHaveBeenCalledTimes(3);
    const plainBody = JSON.parse(mockedHttpRequest.mock.calls[1][0].body as string);
    expect(plainBody.page).toBe('pages/alarm/list');
    const navigatedBody = JSON.parse(mockedHttpRequest.mock.calls[2][0].body as string);
    expect(navigatedBody.page).toBe('pages/alarm/list?alarmRecordId=alarm-record-1');
  });
});

describe('WechatSubscribeMessageChannel device status notification (Phase 2, item 10 #6)', () => {
  it('TC-SUB-101 skip sending when the device status template is not configured (non-Mock)', async () => {
    const repos = createRepos({ authorizations: [createAuthorization()] });
    const channel = createChannel(repos);

    const result = await channel.notifyDeviceStatus(baseDeviceStatusPayload);

    expect(result).toBe(false);
    expect(repos.authorizationRepo.find).not.toHaveBeenCalled();
  });

  it('TC-SUB-102 Mock mode sends successfully via the placeholder template and deducts the quota', async () => {
    process.env.WECHAT_MOCK = 'true';
    const authorization = createAuthorization({
      templateId: 'mock-device-status-template',
      quotaRemaining: 2,
    });
    const repos = createRepos({ authorizations: [authorization] });
    const channel = createChannel(repos);

    const result = await channel.notifyDeviceStatus(baseDeviceStatusPayload);

    expect(result).toBe(true);
    expect(authorization.quotaRemaining).toBe(1);
    // Placeholder template ID participates in authorization query and send; jump to device list page is verified by the real-mode test case
    expect(repos.authorizationRepo.find).toHaveBeenCalledWith({
      where: expect.objectContaining({ templateId: 'mock-device-status-template' }),
    });
    expect(mockedHttpRequest).not.toHaveBeenCalled();
  });

  it('TC-SUB-103 user rate limit: device status notifications share the hourly cap', async () => {
    process.env.WECHAT_MOCK = 'true';
    process.env.WECHAT_SUBSCRIBE_RATE_LIMIT_PER_HOUR = '1';
    const authorization = createAuthorization({
      templateId: 'mock-device-status-template',
      quotaRemaining: 5,
    });
    const repos = createRepos({ authorizations: [authorization] });
    const channel = createChannel(repos);

    const first = await channel.notifyDeviceStatus(baseDeviceStatusPayload);
    const second = await channel.notifyDeviceStatus(baseDeviceStatusPayload);

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(authorization.quotaRemaining).toBe(4);
  });

  it('TC-SUB-104 real mode: sending succeeds after configuring the template, jumping to the device list page with status text mapping', async () => {
    process.env.WECHAT_MP_APPID = 'wx-appid';
    process.env.WECHAT_MP_SECRET = 'wx-secret';
    process.env.WECHAT_SUBSCRIBE_TEMPLATE_DEVICE_STATUS = 'tpl-device';
    mockedHttpRequest
      .mockResolvedValueOnce({
        statusCode: 200,
        headers: {},
        body: JSON.stringify({ access_token: 'mock-token', expires_in: 7200 }),
      })
      .mockResolvedValueOnce({
        statusCode: 200,
        headers: {},
        body: JSON.stringify({ errcode: 0, errmsg: 'ok' }),
      });
    const authorization = createAuthorization({ templateId: 'tpl-device', quotaRemaining: 1 });
    const repos = createRepos({ authorizations: [authorization] });
    const channel = createChannel(repos);

    const result = await channel.notifyDeviceStatus(baseDeviceStatusPayload);

    expect(result).toBe(true);
    expect(authorization.quotaRemaining).toBe(0);
    const sendRequest = mockedHttpRequest.mock.calls[1][0];
    const sendBody = JSON.parse(sendRequest.body as string);
    expect(sendBody.template_id).toBe('tpl-device');
    expect(sendBody.page).toBe('pages/device/list');
    expect(sendBody.data.thing1.value).toBe('Boiler No.1');
    expect(sendBody.data.phrase2.value).toBe('离线');
  });

  it('TC-SUB-105 skip sending when no authorization is available', async () => {
    process.env.WECHAT_MOCK = 'true';
    const repos = createRepos({ authorizations: [] });
    const channel = createChannel(repos);

    const result = await channel.notifyDeviceStatus(baseDeviceStatusPayload);

    expect(result).toBe(false);
    expect(repos.authorizationRepo.save).not.toHaveBeenCalled();
  });
});
