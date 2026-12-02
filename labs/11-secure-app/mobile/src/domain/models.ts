export type Channel = 1 | 2;
export type RelayValue = 'ON' | 'OFF';
export type IconKey = 'home' | 'thermometer' | 'water' | 'plug';
export type Outcome = 'pending' | 'publish_failed' | 'reported_match' | 'timeout' | 'interrupted';
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface Settings {
  host: string;
  port: number;
  path: string;
  autoConnect: boolean;
  installationId: string;
}

export interface DeviceInput {
  name: string;
  room: string;
  studentId: string;
  iconKey: IconKey;
  relay1Label: string;
  relay2Label: string;
}
export interface Device extends DeviceInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}
export interface SensorPayload {
  temp: number | null;
  hum: number | null;
  valid: boolean;
  uptime: number;
  age_s: number | null;
}
export interface SensorSample extends SensorPayload {
  receivedAt: string;
}
export interface RelaySnapshot {
  value: RelayValue;
  receivedAt: string;
  retained: boolean;
}
export interface HistoryItem {
  id: string;
  at: string;
  kind: 'sensor' | 'command' | 'event';
  title: string;
  detail: string;
}
export interface DeviceRuntime {
  status: 'online' | 'offline' | 'unknown';
  subscribed: boolean;
  lastLiveSeen: number | null;
  sensor: SensorSample | null;
  sensorInSession: boolean;
  sensorSeenAt: number | null;
  relays: Partial<Record<Channel, RelaySnapshot>>;
  relayInSession: Partial<Record<Channel, boolean>>;
}
export interface PendingCommand {
  id: string;
  deviceId: string;
  channel: Channel;
  desired: RelayValue;
  startedAt: number;
  sentAt: number | null;
}
export interface StoredDeviceData {
  sensor: SensorSample | null;
  relays: Partial<Record<Channel, RelaySnapshot>>;
}

export const defaultSettings = (installationId: string): Settings => ({
  host: 'broker.emqx.io', port: 8084, path: '/mqtt', autoConnect: true, installationId,
});
export const emptyRuntime = (cache?: StoredDeviceData): DeviceRuntime => ({
  status: 'unknown', subscribed: false, lastLiveSeen: null,
  sensor: cache?.sensor ?? null, sensorInSession: false, sensorSeenAt: null,
  relays: cache?.relays ?? {}, relayInSession: {},
});
export const deviceTopics = (studentId: string) => {
  const prefix = `home/${studentId}`;
  return { prefix, sensor: `${prefix}/sensor`, status: `${prefix}/status`,
    state: (channel: Channel) => `${prefix}/relay/${channel}/state`,
    command: (channel: Channel) => `${prefix}/relay/${channel}/set` };
};
export const subscriptionTopics = (device: Device) => {
  const t = deviceTopics(device.studentId);
  return [t.sensor, t.status, t.state(1), t.state(2)];
};
