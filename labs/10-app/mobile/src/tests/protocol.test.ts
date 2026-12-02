import { describe, expect, it } from 'vitest';
import { parsePacket } from '../domain/protocol';
import { canSend, presence, sensorFresh } from '../domain/presence';
import { emptyRuntime, type Device } from '../domain/models';
import { validateDevice, validateSettings } from '../domain/validation';
import { input } from './support';

const device: Device = { ...input(), id: 'test', createdAt: '', updatedAt: '' };
const parse = (value: unknown) => { const s = JSON.stringify(value);
  return parsePacket(device, 'home/desk-test/sensor', s, Buffer.byteLength(s)); };
describe('MQTT external input', () => {
  it('accepts numeric zero and invalid null as different meanings', () => {
    expect(parse({ temp: 0, hum: 0, valid: true, uptime: 1, age_s: 0 })?.kind).toBe('sensor');
    expect(parse({ temp: null, hum: null, valid: false, uptime: 2, age_s: null })?.kind).toBe('sensor');
  });
  it.each([
    null, [], {}, { temp: '28', hum: 50, valid: true, uptime: 1, age_s: 0 },
    { temp: null, hum: 0, valid: false, uptime: 1, age_s: 0 },
    { temp: 20, hum: 101, valid: true, uptime: 1, age_s: 0 },
    { temp: 20, hum: 50, valid: true, uptime: -1, age_s: 0 },
  ])('rejects invalid sensor schema: %j', value => expect(parse(value)).toBeNull());
  it('rejects malformed, oversized, wrong topic and alternate command casing', () => {
    expect(parsePacket(device, 'home/desk-test/sensor', '{oops', 5)).toBeNull();
    expect(parsePacket(device, 'home/desk-test/relay/1/state', 'ON', 1025)).toBeNull();
    expect(parsePacket(device, 'home/other/relay/1/state', 'ON', 2)).toBeNull();
    expect(parsePacket(device, 'home/desk-test/relay/1/state', 'on', 2)).toBeNull();
  });
});
describe('device and connection forms', () => {
  it('normalizes text and rejects namespace injection / invalid labels', () => {
    expect(validateDevice({ ...input(), name: "  ไทย ' test  " }).name).toBe("ไทย ' test");
    for (const id of ['abc/#', 'a b', 'a'.repeat(25), '']) expect(() => validateDevice(input(id))).toThrow();
    expect(() => validateDevice({ ...input(), relay1Label: '' })).toThrow();
    expect(() => validateSettings({ host: 'wss://broker.emqx.io', port: 8084, path: '/mqtt',
      autoConnect: true, installationId: 'id' })).toThrow();
  });
  it('does not infer online or permission from cache/retained-only', () => {
    const r = emptyRuntime();
    r.relays[1] = { value: 'ON', receivedAt: '2026-01-01', retained: true };
    r.relayInSession[1] = true; r.subscribed = true; r.status = 'online';
    expect(presence(r, 'connected', 1000)).toBe('unknown');
    expect(canSend(r, 'connected', 1000, 1)).toBe(false);
    r.lastLiveSeen = 1000;
    expect(canSend(r, 'connected', 1001, 1)).toBe(true);
    expect(presence(r, 'connected', 16000)).toBe('stale');
    r.sensorInSession = true; r.sensorSeenAt = 1000; r.lastLiveSeen = 15999;
    expect(presence(r, 'connected', 16000)).toBe('online');
    expect(sensorFresh(r, 16000)).toBe(false);
    r.status = 'offline';
    expect(presence(r, 'connected', 1001)).toBe('offline');
  });
});
