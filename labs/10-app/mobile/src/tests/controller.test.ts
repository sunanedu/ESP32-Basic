import { describe, expect, it } from 'vitest';
import { commandKey } from '../services/home-controller';
import { setup } from './support';

describe('reported command lifecycle and reconnect', () => {
  it('waits for a fresh matching report, rejects retained/wrong state then times out', async () => {
    const s = await setup();
    try {
      s.live();
      await s.home.send(s.device.id, 1, 'ON');
      expect(s.home.getSnapshot().runtime[s.device.id].relays[1]?.value).toBe('OFF');
      expect(s.transport.sent).toEqual([{ topic: `${s.prefix}/relay/1/set`, payload: 'ON' }]);
      s.transport.packet(`${s.prefix}/relay/1/state`, 'ON', true);
      expect(s.home.getSnapshot().pending[commandKey(s.device.id, 1)]).toBeDefined();
      s.transport.packet(`${s.prefix}/relay/1/state`, 'OFF');
      s.advance(8000);
      expect(s.home.getSnapshot().pending).toEqual({});
      await s.flush();
      expect((await s.repo.history(s.device.id)).find(h => h.kind === 'command')?.detail).toContain('ยังไม่พบรายงาน');
    } finally { await s.close(); }
  });
  it('matches live state, records publish failure, and handles two channels independently', async () => {
    const s = await setup();
    try {
      s.live();
      await Promise.all([s.home.send(s.device.id, 1, 'ON'), s.home.send(s.device.id, 2, 'ON')]);
      s.transport.packet(`${s.prefix}/relay/1/state`, 'ON');
      expect(Object.keys(s.home.getSnapshot().pending)).toEqual([commandKey(s.device.id, 2)]);
      s.advance(8000); await s.flush();
      const history = (await s.repo.history(s.device.id)).filter(h => h.kind === 'command');
      expect(history.some(h => h.detail.includes('ได้รับรายงาน'))).toBe(true);
      expect(history.some(h => h.detail.includes('ยังไม่พบรายงาน'))).toBe(true);
      s.transport.errorOnPublish = true;
      await s.home.send(s.device.id, 1, 'OFF');
      await s.flush();
      expect((await s.repo.history(s.device.id)).some(h => h.detail === 'ส่งไม่สำเร็จ')).toBe(true);
    } finally { await s.close(); }
  });
  it('does not replay after disconnect/background and ignores callbacks from an ended client', async () => {
    const s = await setup();
    try {
      s.live(); await s.home.send(s.device.id, 1, 'ON');
      s.transport.events.disconnected();
      expect(s.home.canSend(s.device.id, 1)).toBe(false);
      await expect(s.home.send(s.device.id, 1, 'ON')).rejects.toThrow();
      s.transport.events.connected();
      expect(s.transport.sent.length).toBe(1);
      expect(s.home.canSend(s.device.id, 1)).toBe(false);
      s.home.setActive(false); s.home.setActive(true);
      const newest = s.transports.at(-1)!;
      s.transport.events.connected();
      expect(s.home.getSnapshot().connection).toBe('connecting');
      newest.events.connected();
      expect(newest.subscriptions.length).toBe(1);
      expect(newest.sent).toEqual([]);
    } finally { await s.close(); }
  });
  it('keeps invalid sensor distinct from liveness and local actions never publish', async () => {
    const s = await setup();
    try {
      s.live();
      s.transport.packet(`${s.prefix}/sensor`, { temp: null, hum: null, valid: false, uptime: 10, age_s: 5 });
      expect(s.home.isOnline(s.device.id)).toBe('online');
      expect(s.home.getSnapshot().runtime[s.device.id].sensor?.valid).toBe(false);
      await s.home.saveDevice({ ...s.device, name: 'ชื่อใหม่' }, s.device.id);
      await s.home.clearHistory();
      await s.home.deleteDevice(s.device.id);
      expect(s.transport.sent).toEqual([]);
      expect(s.transport.unsubscribed.length).toBe(1);
      expect(s.home.getSnapshot().devices).toEqual([]);
    } finally { await s.close(); }
  });
});
