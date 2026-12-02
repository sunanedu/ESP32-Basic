import { defaultSettings, type Channel, type Device, type DeviceInput, type HistoryItem,
  type Outcome, type RelaySnapshot, type SensorSample, type Settings, type StoredDeviceData } from '../domain/models';
import { validateDevice, validateSettings } from '../domain/validation';

export type SqlParam = string | number | null;
export interface SqlExecutor {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: SqlParam[]): Promise<unknown>;
  getFirstAsync<T>(sql: string, ...params: SqlParam[]): Promise<T | null>;
  getAllAsync<T>(sql: string, ...params: SqlParam[]): Promise<T[]>;
}
export interface SqlDatabase extends SqlExecutor {
  withExclusiveTransactionAsync(task: (tx: SqlExecutor) => Promise<void>): Promise<void>;
}

export const SCHEMA_V1 = `
CREATE TABLE app_settings (
 id INTEGER PRIMARY KEY CHECK(id=1), schemaVersion INTEGER NOT NULL,
 host TEXT NOT NULL, port INTEGER NOT NULL, path TEXT NOT NULL,
 autoConnect INTEGER NOT NULL, installationId TEXT NOT NULL, updatedAt TEXT NOT NULL
);
CREATE TABLE devices (
 id TEXT PRIMARY KEY, studentId TEXT NOT NULL UNIQUE COLLATE BINARY,
 name TEXT NOT NULL, room TEXT NOT NULL, iconKey TEXT NOT NULL,
 relay1Label TEXT NOT NULL, relay2Label TEXT NOT NULL,
 createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
);`;
const SCHEMA_V2 = `
CREATE TABLE sensor_samples (
 id TEXT PRIMARY KEY, deviceId TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
 receivedAt TEXT NOT NULL, temp REAL, hum REAL, valid INTEGER NOT NULL,
 uptime INTEGER NOT NULL, ageSeconds INTEGER
);
CREATE INDEX sensor_device_time ON sensor_samples(deviceId, receivedAt);
CREATE TABLE relay_snapshots (
 deviceId TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE, channel INTEGER NOT NULL,
 reported TEXT NOT NULL, receivedAt TEXT NOT NULL, wasRetained INTEGER NOT NULL,
 PRIMARY KEY(deviceId, channel)
);
CREATE TABLE commands (
 id TEXT PRIMARY KEY, deviceId TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
 channel INTEGER NOT NULL, desired TEXT NOT NULL, requestedAt TEXT NOT NULL,
 completedAt TEXT, outcome TEXT NOT NULL
);
CREATE INDEX commands_device_time ON commands(deviceId, requestedAt);
CREATE TABLE device_events (
 id TEXT PRIMARY KEY, deviceId TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
 kind TEXT NOT NULL, summary TEXT NOT NULL, receivedAt TEXT NOT NULL
);
CREATE INDEX events_device_time ON device_events(deviceId, receivedAt);
`;

type SensorRow = { temp: number | null; hum: number | null; valid: number;
  uptime: number; ageSeconds: number | null; receivedAt: string };
type RelayRow = { channel: Channel; reported: 'ON' | 'OFF'; receivedAt: string; wasRetained: number };

export class Repository {
  private tail: Promise<unknown> = Promise.resolve();
  constructor(private db: SqlDatabase, private newId: () => string, private now = () => new Date().toISOString()) {}

  // serialize การเขียน เพื่อไม่ให้ transaction ของ UI และ MQTT แทรกกัน
  private write<T>(work: (tx: SqlExecutor) => Promise<T>): Promise<T> {
    const result = this.tail.then(async () => {
      let value!: T;
      await this.db.withExclusiveTransactionAsync(async tx => { value = await work(tx); });
      return value;
    });
    this.tail = result.catch(() => undefined);
    return result;
  }

  async initialize(): Promise<void> {
    await this.db.execAsync('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    const version = (await this.db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
    if (version > 2) throw new Error('ฐานข้อมูลเป็นรุ่นใหม่กว่าแอป กรุณาอัปเดตแอปโดยไม่ล้างข้อมูล');
    await this.write(async tx => {
      if (version < 1) await tx.execAsync(SCHEMA_V1);
      if (version < 2) await tx.execAsync(SCHEMA_V2);
      await tx.execAsync('PRAGMA user_version=2');
      const settings = defaultSettings(this.newId());
      await tx.runAsync(`INSERT OR IGNORE INTO app_settings
        VALUES(1,2,?,?,?,?,?,?)`, settings.host, settings.port, settings.path,
        settings.autoConnect ? 1 : 0, settings.installationId, this.now());
      await tx.runAsync('UPDATE app_settings SET schemaVersion=2 WHERE id=1');
      // pending เก่ามีไว้เป็นหลักฐาน ไม่ใช่คิวส่งคำสั่ง
      await tx.runAsync(`UPDATE commands SET outcome='interrupted', completedAt=? WHERE outcome='pending'`, this.now());
      const ids = await tx.getAllAsync<{ id: string }>('SELECT id FROM devices');
      for (const { id } of ids) await this.prune(tx, id);
    });
  }

  async settings(): Promise<Settings> {
    await this.tail;
    const row = await this.db.getFirstAsync<Omit<Settings, 'autoConnect'> & { autoConnect: number }>('SELECT * FROM app_settings WHERE id=1');
    if (!row) throw new Error('ไม่พบการตั้งค่าในฐานข้อมูล');
    return { host: row.host, port: row.port, path: row.path, installationId: row.installationId, autoConnect: !!row.autoConnect };
  }
  async saveSettings(input: Settings) {
    const s = validateSettings(input);
    await this.write(tx => tx.runAsync(`UPDATE app_settings SET host=?,port=?,path=?,autoConnect=?,updatedAt=? WHERE id=1`,
      s.host, s.port, s.path, s.autoConnect ? 1 : 0, this.now()));
    return s;
  }
  async devices(): Promise<Device[]> {
    await this.tail;
    return this.db.getAllAsync<Device>('SELECT * FROM devices ORDER BY createdAt, rowid');
  }
  async saveDevice(input: DeviceInput, id?: string): Promise<Device> {
    const v = validateDevice(input);
    return this.write(async tx => {
      const duplicate = await tx.getFirstAsync<{ id: string }>('SELECT id FROM devices WHERE studentId=? AND id<>?',
        v.studentId, id ?? '');
      if (duplicate) throw new Error('STUDENT_ID นี้มีอยู่แล้วในโทรศัพท์');
      const previous = id ? await tx.getFirstAsync<Device>('SELECT * FROM devices WHERE id=?', id) : null;
      if (id && !previous) throw new Error('ไม่พบอุปกรณ์ที่ต้องการแก้ไข');
      if (previous && previous.studentId !== v.studentId) throw new Error('เปลี่ยน STUDENT_ID ไม่ได้ ให้เพิ่มอุปกรณ์ใหม่');
      if (!id) {
        const count = await tx.getFirstAsync<{ total: number }>('SELECT count(*) AS total FROM devices');
        if ((count?.total ?? 0) >= 5) throw new Error('เพิ่มอุปกรณ์ได้สูงสุด 5 บอร์ด');
      }
      const device: Device = { ...v, id: id ?? this.newId(), createdAt: previous?.createdAt ?? this.now(), updatedAt: this.now() };
      await tx.runAsync(`INSERT INTO devices VALUES(?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name,room=excluded.room,iconKey=excluded.iconKey,
        relay1Label=excluded.relay1Label,relay2Label=excluded.relay2Label,updatedAt=excluded.updatedAt`,
      device.id, device.studentId, device.name, device.room, device.iconKey, device.relay1Label, device.relay2Label,
      device.createdAt, device.updatedAt);
      return device;
    });
  }
  async deleteDevice(id: string) {
    await this.write(async tx => {
      for (const table of ['sensor_samples', 'relay_snapshots', 'commands', 'device_events']) {
        await tx.runAsync(`DELETE FROM ${table} WHERE deviceId=?`, id);
      }
      await tx.runAsync('DELETE FROM devices WHERE id=?', id);
    });
  }
  async clearHistory() {
    await this.write(async tx => {
      await tx.runAsync('DELETE FROM sensor_samples');
      await tx.runAsync('DELETE FROM commands');
      await tx.runAsync('DELETE FROM device_events');
    });
  }
  async cached(id: string): Promise<StoredDeviceData> {
    await this.tail;
    const sensor = await this.db.getFirstAsync<SensorRow>('SELECT * FROM sensor_samples WHERE deviceId=? ORDER BY receivedAt DESC,rowid DESC LIMIT 1', id);
    const rows = await this.db.getAllAsync<RelayRow>('SELECT * FROM relay_snapshots WHERE deviceId=?', id);
    const relays: Partial<Record<Channel, RelaySnapshot>> = {};
    rows.forEach(r => { relays[r.channel] = { value: r.reported, receivedAt: r.receivedAt, retained: !!r.wasRetained }; });
    return { sensor: sensor ? { temp: sensor.temp, hum: sensor.hum, valid: !!sensor.valid, uptime: sensor.uptime,
      age_s: sensor.ageSeconds, receivedAt: sensor.receivedAt } : null, relays };
  }
  async sensor(id: string, s: SensorSample) {
    await this.write(async tx => {
      await tx.runAsync('INSERT INTO sensor_samples VALUES(?,?,?,?,?,?,?,?)',
        this.newId(), id, s.receivedAt, s.temp, s.hum, s.valid ? 1 : 0, s.uptime, s.age_s);
      await this.prune(tx, id);
    });
  }
  async relay(id: string, channel: Channel, s: RelaySnapshot) {
    await this.write(tx => tx.runAsync(`INSERT INTO relay_snapshots VALUES(?,?,?,?,?)
      ON CONFLICT(deviceId,channel) DO UPDATE SET reported=excluded.reported,
      receivedAt=excluded.receivedAt,wasRetained=excluded.wasRetained`,
    id, channel, s.value, s.receivedAt, s.retained ? 1 : 0));
  }
  async command(id: string, deviceId: string, channel: Channel, desired: string) {
    await this.write(tx => tx.runAsync('INSERT INTO commands VALUES(?,?,?,?,?,?,?)',
      id, deviceId, channel, desired, this.now(), null, 'pending'));
  }
  async finishCommand(id: string, deviceId: string, outcome: Outcome) {
    await this.write(async tx => {
      await tx.runAsync(`UPDATE commands SET outcome=?,completedAt=? WHERE id=? AND outcome='pending'`,
        outcome, this.now(), id);
      await this.prune(tx, deviceId);
    });
  }
  async event(id: string, kind: string, summary: string) {
    await this.write(async tx => {
      await tx.runAsync('INSERT INTO device_events VALUES(?,?,?,?,?)', this.newId(), id, kind, summary, this.now());
      await this.prune(tx, id);
    });
  }
  private async prune(tx: SqlExecutor, id: string) {
    const cutoff = new Date(Date.parse(this.now()) - 7 * 86400_000).toISOString();
    await tx.runAsync(`DELETE FROM sensor_samples WHERE deviceId=? AND (receivedAt<? OR id IN
      (SELECT id FROM sensor_samples WHERE deviceId=? ORDER BY receivedAt DESC,rowid DESC LIMIT -1 OFFSET 10000))`, id, cutoff, id);
    await tx.runAsync(`DELETE FROM commands WHERE deviceId=? AND id IN
      (SELECT id FROM commands WHERE deviceId=? ORDER BY requestedAt DESC,rowid DESC LIMIT -1 OFFSET 1000)`, id, id);
    await tx.runAsync(`DELETE FROM device_events WHERE deviceId=? AND id IN
      (SELECT id FROM device_events WHERE deviceId=? ORDER BY receivedAt DESC,rowid DESC LIMIT -1 OFFSET 500)`, id, id);
  }
  async counts() {
    await this.tail;
    const row = await this.db.getFirstAsync<{ samples: number; devices: number }>(`SELECT
      (SELECT count(*) FROM sensor_samples) AS samples, (SELECT count(*) FROM devices) AS devices`);
    return row ?? { samples: 0, devices: 0 };
  }
  async history(id: string): Promise<HistoryItem[]> {
    await this.tail;
    const samples = await this.db.getAllAsync<SensorRow & { id: string }>(`SELECT * FROM sensor_samples
      WHERE deviceId=? ORDER BY receivedAt DESC,rowid DESC LIMIT 60`, id);
    const commands = await this.db.getAllAsync<{ id: string; channel: number; desired: string; outcome: Outcome; requestedAt: string }>(
      'SELECT * FROM commands WHERE deviceId=? ORDER BY requestedAt DESC,rowid DESC LIMIT 50', id);
    const events = await this.db.getAllAsync<{ id: string; kind: string; summary: string; receivedAt: string }>(
      'SELECT * FROM device_events WHERE deviceId=? ORDER BY receivedAt DESC,rowid DESC LIMIT 50', id);
    const labels: Record<Outcome, string> = { pending: 'รอรายงาน', publish_failed: 'ส่งไม่สำเร็จ',
      reported_match: 'ได้รับรายงานที่ตรงกัน', timeout: 'ยังไม่พบรายงานที่ตรงกัน', interrupted: 'การเชื่อมต่อถูกยกเลิก' };
    return [
      ...samples.map(s => ({ id: s.id, at: s.receivedAt, kind: 'sensor' as const,
        title: s.valid ? `${s.temp?.toFixed(1)} °C · ${s.hum} %RH` : 'อ่าน sensor ไม่ได้',
        detail: s.valid ? `ข้อมูลจาก DHT11 · uptime ${s.uptime}s` : 'valid=false · ไม่มีค่าตัวเลขในรอบนี้' })),
      ...commands.map(c => ({ id: c.id, at: c.requestedAt, kind: 'command' as const,
        title: `Relay ${c.channel} · ${c.desired === 'ON' ? 'เปิด' : 'ปิด'}`, detail: labels[c.outcome] })),
      ...events.map(e => ({ id: e.id, at: e.receivedAt, kind: 'event' as const, title: e.summary, detail: e.kind })),
    ].sort((a, b) => b.at.localeCompare(a.at));
  }
}
