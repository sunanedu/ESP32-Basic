import { afterEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Repository, SCHEMA_V1 } from '../database/repository';
import { TestDatabase, input } from './support';

const databases: TestDatabase[] = [];
const db = () => { const d = new TestDatabase(); databases.push(d); return d; };
afterEach(() => { databases.splice(0).forEach(d => d.close()); });
describe('real SQLite repository', () => {
  it('persists Thai/quotes, validates duplicates/max5 and preserves namespace on edit', async () => {
    const r = new Repository(db(), randomUUID);
    await r.initialize();
    const d = await r.saveDevice({ ...input(), name: "ห้อง ' ไทย" });
    expect((await r.devices())[0].name).toBe("ห้อง ' ไทย");
    await expect(r.saveDevice(input())).rejects.toThrow('มีอยู่แล้ว');
    await expect(r.saveDevice(input('changed'), d.id)).rejects.toThrow('เปลี่ยน STUDENT_ID');
    for (let i = 0; i < 4; i++) await r.saveDevice(input(`test-${i}`));
    await expect(r.saveDevice(input('sixth'))).rejects.toThrow('สูงสุด 5');
  });
  it('migrates version1 without discarding profiles and interrupts old pending', async () => {
    const d = db();
    await d.execAsync(SCHEMA_V1 + 'PRAGMA user_version=1;');
    await d.runAsync('INSERT INTO devices VALUES(?,?,?,?,?,?,?,?,?)',
      'old-id', 'old-student', 'ข้อมูลเดิม', '', 'home', 'R1', 'R2', '2026-01-01', '2026-01-01');
    const r = new Repository(d, randomUUID);
    await r.initialize();
    await r.command('pending', 'old-id', 1, 'ON');
    await r.initialize();
    expect((await r.devices())[0].name).toBe('ข้อมูลเดิม');
    expect((await r.history('old-id')).find(h => h.id === 'pending')?.detail).toBe('การเชื่อมต่อถูกยกเลิก');
  });
  it('clears history without profiles/settings and deletes child rows with a device', async () => {
    const d = db(), r = new Repository(d, randomUUID);
    await r.initialize();
    const device = await r.saveDevice(input());
    await r.sensor(device.id, { temp: null, hum: null, valid: false, uptime: 5, age_s: null, receivedAt: new Date().toISOString() });
    await r.relay(device.id, 1, { value: 'OFF', retained: true, receivedAt: new Date().toISOString() });
    await r.clearHistory();
    expect((await r.devices()).length).toBe(1);
    expect((await r.cached(device.id)).relays[1]?.value).toBe('OFF');
    await r.deleteDevice(device.id);
    expect((await r.devices()).length).toBe(0);
    expect((await r.cached(device.id)).relays).toEqual({});
    expect((await r.settings()).host).toBe('broker.emqx.io');
  });
  it('prunes per-device count/age bounds and propagates storage errors', async () => {
    const d = db(), r = new Repository(d, randomUUID, () => '2026-11-26T10:00:00.000Z');
    await r.initialize(); const device = await r.saveDevice(input());
    await d.execAsync(`WITH RECURSIVE seq(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM seq WHERE x<10020)
      INSERT INTO sensor_samples SELECT cast(x AS TEXT),'${device.id}','2026-11-26T09:00:00.000Z',28,61,1,5,0 FROM seq;`);
    await r.sensor(device.id, { temp: 29, hum: 61, valid: true, uptime: 10, age_s: 0, receivedAt: '2026-11-26T10:00:00.000Z' });
    expect((await r.counts()).samples).toBe(10000);
    await r.sensor(device.id, { temp: 1, hum: 1, valid: true, uptime: 1, age_s: 0, receivedAt: '2026-11-01T00:00:00.000Z' });
    expect((await r.counts()).samples).toBe(10000);
    await d.execAsync('DROP TABLE devices');
    await expect(r.saveDevice(input('storage-failure'))).rejects.toThrow();
  });
});
