import * as SQLite from 'expo-sqlite';
import type { Device, PublicEvent } from './models';
let database: Promise<SQLite.SQLiteDatabase> | null = null;
async function db() {
  database ??= (async () => {
    const value = await SQLite.openDatabaseAsync('homeguard-public.db');
    await value.execAsync('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS device_profiles(handle TEXT PRIMARY KEY, device_id TEXT NOT NULL, label TEXT NOT NULL, broker_id TEXT NOT NULL); CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL, handle TEXT, time INTEGER NOT NULL); PRAGMA user_version=3;');
    return value;
  })();
  return database;
}
export async function cachePublicDevices(devices: Device[]) {
  const value = await db();
  await value.withTransactionAsync(async () => {
    await value.runAsync('DELETE FROM device_profiles');
    for (const device of devices) await value.runAsync('INSERT INTO device_profiles VALUES(?,?,?,?)', device.handle, device.deviceId, device.label, device.brokerId);
  });
}
export async function addEvent(event: PublicEvent) {
  if (!/^[A-Z_]{1,64}$/.test(event.code)) return;
  const value = await db();
  await value.runAsync('INSERT INTO events(code,handle,time) VALUES(?,?,?)', event.code, event.handle ?? null, event.time);
  await value.runAsync('DELETE FROM events WHERE id NOT IN (SELECT id FROM events ORDER BY id DESC LIMIT 200)');
}
export async function loadEvents(): Promise<PublicEvent[]> {
  return (await db()).getAllAsync<PublicEvent>('SELECT code,handle,time FROM events ORDER BY id DESC LIMIT 30');
}
