import { deviceTopics, type Channel, type Device, type RelayValue, type SensorPayload } from './models';

export type ParsedPacket =
  | { kind: 'status'; value: 'online' | 'offline' }
  | { kind: 'relay'; channel: Channel; value: RelayValue }
  | { kind: 'sensor'; value: SensorPayload };

const unsigned = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function parsePacket(device: Device, topic: string, text: string, byteLength: number): ParsedPacket | null {
  if (byteLength > 1024 || byteLength < 1) return null;
  const t = deviceTopics(device.studentId);
  if (topic === t.status) return text === 'online' || text === 'offline' ? { kind: 'status', value: text } : null;
  for (const channel of [1, 2] as const) {
    if (topic === t.state(channel)) {
      return text === 'ON' || text === 'OFF' ? { kind: 'relay', channel, value: text } : null;
    }
  }
  if (topic !== t.sensor) return null;
  try {
    const v: unknown = JSON.parse(text);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const p = v as Record<string, unknown>;
    if (typeof p.valid !== 'boolean' || !unsigned(p.uptime) || !(p.age_s === null || unsigned(p.age_s))) return null;
    if (p.valid) {
      if (typeof p.temp !== 'number' || !Number.isFinite(p.temp) || typeof p.hum !== 'number' ||
          !Number.isFinite(p.hum) || p.hum < 0 || p.hum > 100) return null;
    } else if (p.temp !== null || p.hum !== null) return null;
    return { kind: 'sensor', value: { temp: p.temp as number | null, hum: p.hum as number | null,
      valid: p.valid, uptime: p.uptime, age_s: p.age_s as number | null } };
  } catch { return null; }
}
