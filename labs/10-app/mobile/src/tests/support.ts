import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { Repository, type SqlDatabase, type SqlExecutor, type SqlParam } from '../database/repository';
import { HomeController } from '../services/home-controller';
import type { Settings } from '../domain/models';
import type { Transport, TransportEvents } from '../services/transport';

export class TestDatabase implements SqlDatabase {
  native: DatabaseSync;
  constructor(path = ':memory:') { this.native = new DatabaseSync(path); }
  async execAsync(sql: string) { this.native.exec(sql); }
  async runAsync(sql: string, ...params: SqlParam[]) { return this.native.prepare(sql).run(...params); }
  async getFirstAsync<T>(sql: string, ...params: SqlParam[]): Promise<T | null> {
    return this.native.prepare(sql).get(...params) as T ?? null;
  }
  async getAllAsync<T>(sql: string, ...params: SqlParam[]): Promise<T[]> {
    return this.native.prepare(sql).all(...params) as T[];
  }
  async withExclusiveTransactionAsync(task: (tx: SqlExecutor) => Promise<void>) {
    this.native.exec('BEGIN IMMEDIATE');
    try { await task(this); this.native.exec('COMMIT'); }
    catch (e) { this.native.exec('ROLLBACK'); throw e; }
  }
  close() { this.native.close(); }
}
export const input = (studentId = 'desk-test') => ({ name: 'ชุดทดลอง 01', room: 'ห้องเรียน', studentId,
  iconKey: 'home' as const, relay1Label: 'ไฟสาธิต', relay2Label: 'โหลดสำรอง' });
export class FakeTransport implements Transport {
  events!: TransportEvents;
  sent: { topic: string; payload: string }[] = [];
  subscriptions: string[][] = [];
  unsubscribed: string[][] = [];
  ended = false;
  errorOnPublish = false;
  start(events: TransportEvents) { this.events = events; }
  subscribe(topics: string[], callback: (error?: Error) => void) { this.subscriptions.push(topics); callback(); }
  unsubscribe(topics: string[]) { this.unsubscribed.push(topics); }
  publish(topic: string, payload: string, callback: (error?: Error) => void) {
    this.sent.push({ topic, payload });
    callback(this.errorOnPublish ? new Error('test network failure') : undefined);
  }
  end() { this.ended = true; }
  packet(topic: string, value: unknown, retained = false) {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    this.events.packet({ topic, text, byteLength: Buffer.byteLength(text), retained });
  }
}
export async function setup() {
  const db = new TestDatabase();
  let now = 1000;
  const repo = new Repository(db, randomUUID);
  const transports: FakeTransport[] = [];
  const factory = (_settings: Settings) => { const t = new FakeTransport(); transports.push(t); return t; };
  const home = new HomeController(repo, factory, randomUUID, () => now);
  await home.initialize();
  const device = await home.saveDevice(input());
  const transport = transports.at(-1)!;
  transport.events.connected();
  const prefix = `home/${device.studentId}`;
  const live = () => {
    transport.packet(`${prefix}/status`, 'online', true);
    transport.packet(`${prefix}/relay/1/state`, 'OFF', true);
    transport.packet(`${prefix}/relay/2/state`, 'OFF', true);
    transport.packet(`${prefix}/sensor`, { temp: 28, hum: 61, valid: true, uptime: 5, age_s: 0 });
  };
  const flush = async () => { await repo.devices(); await home.refreshHistory(); };
  return { db, repo, home, device, transport, transports, prefix, live, flush,
    advance: (ms: number) => { now += ms; home.tick(); },
    close: async () => { home.dispose(); await repo.devices(); db.close(); } };
}
