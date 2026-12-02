import { Repository } from '../database/repository';
import { canSend, COMMAND_TIMEOUT_MS, presence } from '../domain/presence';
import { parsePacket } from '../domain/protocol';
import { deviceTopics, emptyRuntime, subscriptionTopics, type Channel, type ConnectionState,
  type Device, type DeviceInput, type DeviceRuntime, type HistoryItem, type Outcome,
  type PendingCommand, type RelayValue, type Settings } from '../domain/models';
import type { Packet, Transport, TransportFactory } from './transport';

export interface HomeSnapshot {
  loading: boolean;
  error: string | null;
  connection: ConnectionState;
  connectionError: string | null;
  settings: Settings | null;
  devices: Device[];
  selectedId: string | null;
  runtime: Record<string, DeviceRuntime>;
  pending: Record<string, PendingCommand>;
  history: HistoryItem[];
  counts: { devices: number; samples: number };
  now: number;
}
export const commandKey = (deviceId: string, channel: Channel) => `${deviceId}:${channel}`;

export class HomeController {
  private state: HomeSnapshot;
  private listeners = new Set<() => void>();
  private transport: Transport | null = null;
  private generation = 0;
  private session = 0;
  private active = true;
  private userDisconnected = false;
  private resumeRequested = false;
  private deleting = new Set<string>();
  private parserEventAt = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(readonly repository: Repository, private factory: TransportFactory,
    private newId: () => string, private clock = () => performance.now(),
    private date = () => new Date().toISOString()) {
    this.state = { loading: true, error: null, connection: 'disconnected', connectionError: null,
      settings: null, devices: [], selectedId: null, runtime: {}, pending: {}, history: [],
      counts: { devices: 0, samples: 0 }, now: this.clock() };
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(patch: Partial<HomeSnapshot>) {
    this.state = { ...this.state, ...patch, now: this.clock() };
    this.listeners.forEach(listener => listener());
  }
  dismissError() { this.update({ error: null }); }
  private fail = (error: unknown) => {
    this.update({ error: error instanceof Error ? error.message : 'เกิดข้อผิดพลาด กรุณาลองใหม่' });
  };
  private persist(work: Promise<unknown>) { void work.catch(this.fail); }

  async initialize() {
    try {
      await this.repository.initialize();
      const [settings, devices, counts] = await Promise.all([
        this.repository.settings(), this.repository.devices(), this.repository.counts(),
      ]);
      const runtime: Record<string, DeviceRuntime> = {};
      for (const d of devices) runtime[d.id] = emptyRuntime(await this.repository.cached(d.id));
      this.update({ loading: false, settings, devices, counts, runtime, selectedId: devices[0]?.id ?? null, error: null });
      await this.refreshHistory();
      if (!this.timer) this.timer = setInterval(() => this.tick(), 1000);
      if (settings.autoConnect && devices.length > 0 && this.active) this.connect();
    } catch (error) { this.update({ loading: false }); this.fail(error); }
  }

  private resetSession() {
    const runtime = Object.fromEntries(Object.entries(this.state.runtime).map(([id, r]) =>
      [id, { ...r, status: 'unknown' as const, subscribed: false, lastLiveSeen: null,
        sensorInSession: false, sensorSeenAt: null, relayInSession: {} }]));
    this.update({ runtime });
  }
  private stop() {
    this.generation++;
    const transport = this.transport;
    this.transport = null;
    transport?.end();
    this.interruptAll();
    this.resetSession();
    this.update({ connection: 'disconnected' });
  }
  connect() {
    if (!this.state.settings || !this.state.devices.length || !this.active) return;
    this.stop();
    this.userDisconnected = false;
    const generation = this.generation;
    const transport = this.factory(this.state.settings);
    this.transport = transport;
    this.update({ connection: 'connecting', connectionError: null });
    const valid = () => this.transport === transport && generation === this.generation;
    transport.start({
      connected: () => {
        if (!valid()) return;
        this.session++;
        this.interruptAll();
        this.resetSession();
        this.update({ connection: 'connected', connectionError: null });
        for (const device of this.state.devices) this.subscribeDevice(device);
      },
      disconnected: () => {
        if (!valid()) return;
        this.session++;
        this.interruptAll();
        this.resetSession();
        this.update({ connection: 'disconnected' });
      },
      error: error => { if (valid()) this.update({ connectionError: `เชื่อมต่อไม่ได้: ${error.message}`,
        connection: this.state.connection === 'connected' ? 'connected' : 'error' }); },
      packet: packet => { if (valid() && this.state.connection === 'connected') this.receive(packet); },
    });
  }
  disconnect() { this.userDisconnected = true; this.stop(); }
  setActive(active: boolean) {
    if (this.active === active) return;
    this.active = active;
    if (!active) {
      this.resumeRequested = this.transport !== null && !this.userDisconnected;
      this.stop();
    } else if (!this.userDisconnected && (this.resumeRequested || this.state.settings?.autoConnect)) {
      this.connect();
    }
  }
  private subscribeDevice(device: Device) {
    const transport = this.transport;
    if (!transport || this.state.connection !== 'connected') return;
    const generation = this.generation, session = this.session;
    transport.subscribe(subscriptionTopics(device), error => {
      if (this.transport !== transport || this.generation !== generation || this.session !== session ||
          !this.state.runtime[device.id] || this.deleting.has(device.id)) return;
      if (error) { this.update({ connectionError: error.message }); return; }
      this.setRuntime(device.id, { subscribed: true });
    });
  }
  private setRuntime(id: string, patch: Partial<DeviceRuntime>) {
    if (!this.state.runtime[id]) return;
    this.update({ runtime: { ...this.state.runtime, [id]: { ...this.state.runtime[id], ...patch } } });
  }

  receive(packet: Packet) {
    const device = this.state.devices.find(d => packet.topic.startsWith(`${deviceTopics(d.studentId).prefix}/`));
    if (!device || this.deleting.has(device.id)) return;
    const parsed = parsePacket(device, packet.topic, packet.text, packet.byteLength);
    if (!parsed) {
      const last = this.parserEventAt.get(device.id);
      if (last === undefined || this.clock() - last > 30_000) {
        this.parserEventAt.set(device.id, this.clock());
        this.persist(this.repository.event(device.id, 'parser', 'ข้ามข้อความ MQTT ที่รูปแบบไม่ถูกต้อง'));
      }
      return;
    }
    const r = this.state.runtime[device.id], receivedAt = this.date();
    if (parsed.kind === 'status') {
      this.setRuntime(device.id, { status: parsed.value });
      if (parsed.value === 'offline') this.interruptDevice(device.id);
      return;
    }
    // Retained replay ไม่ยืนยันว่าบอร์ดยังส่งข้อมูลอยู่ใน session นี้
    const live = packet.retained ? {} : { lastLiveSeen: this.clock() };
    if (parsed.kind === 'sensor') {
      const sensor = { ...parsed.value, receivedAt };
      this.setRuntime(device.id, { ...live, sensor, sensorInSession: !packet.retained,
        sensorSeenAt: packet.retained ? null : this.clock() });
      if (!packet.retained) this.persist(this.repository.sensor(device.id, sensor).then(() => this.refreshHistory()));
    } else {
      const relay = { value: parsed.value, receivedAt, retained: packet.retained };
      this.setRuntime(device.id, { ...live, relays: { ...r.relays, [parsed.channel]: relay },
        relayInSession: { ...r.relayInSession, [parsed.channel]: true } });
      this.persist(this.repository.relay(device.id, parsed.channel, relay));
      if (r.relays[parsed.channel]?.value !== parsed.value) {
        this.persist(this.repository.event(device.id, 'reported',
          `Relay ${parsed.channel} รายงาน${parsed.value === 'ON' ? 'เปิด' : 'ปิด'}`).then(() => this.refreshHistory()));
      }
      const key = commandKey(device.id, parsed.channel), pending = this.state.pending[key];
      if (!packet.retained && pending?.sentAt !== null && pending?.sentAt !== undefined &&
          this.clock() >= pending.sentAt && parsed.value === pending.desired) {
        this.complete(key, 'reported_match');
      }
    }
  }
  tick() {
    for (const [key, pending] of Object.entries(this.state.pending)) {
      if (this.clock() - pending.startedAt >= COMMAND_TIMEOUT_MS) this.complete(key, 'timeout');
    }
    this.update({});
  }
  isOnline(id: string) {
    const r = this.state.runtime[id];
    return r ? presence(r, this.state.connection, this.clock()) : 'unknown';
  }
  canSend(id: string, channel: Channel) {
    const r = this.state.runtime[id];
    return !!r && canSend(r, this.state.connection, this.clock(), channel, this.state.pending[commandKey(id, channel)]);
  }
  async send(id: string, channel: Channel, desired: RelayValue) {
    const device = this.state.devices.find(d => d.id === id);
    if (!device || !this.canSend(id, channel) || !this.transport) throw new Error('ยังสั่งงานไม่ได้ กรุณารอข้อมูลสดจาก ESP32');
    const key = commandKey(id, channel), commandId = this.newId(), generation = this.generation, session = this.session;
    const pending: PendingCommand = { id: commandId, deviceId: id, channel, desired, startedAt: this.clock(), sentAt: null };
    this.update({ pending: { ...this.state.pending, [key]: pending } });
    try {
      await this.repository.command(commandId, id, channel, desired);
      if (this.state.pending[key]?.id !== commandId || this.generation !== generation || this.session !== session) {
        await this.repository.finishCommand(commandId, id, 'interrupted');
        return;
      }
      if (!this.transport || this.isOnline(id) !== 'online') { this.complete(key, 'interrupted'); return; }
      const now = this.clock();
      this.update({ pending: { ...this.state.pending, [key]: { ...pending, startedAt: now, sentAt: now } } });
      this.transport.publish(deviceTopics(device.studentId).command(channel), desired, error => {
        if (error && this.state.pending[key]?.id === commandId) this.complete(key, 'publish_failed');
      });
      await this.refreshHistory();
    } catch (error) {
      if (this.state.pending[key]?.id === commandId) this.complete(key, 'publish_failed');
      this.fail(error);
      throw error;
    }
  }
  private complete(key: string, outcome: Outcome) {
    const pending = this.state.pending[key];
    if (!pending) return;
    const next = { ...this.state.pending };
    delete next[key];
    this.update({ pending: next });
    this.persist(this.repository.finishCommand(pending.id, pending.deviceId, outcome).then(() => this.refreshHistory()));
  }
  private interruptDevice(id: string) {
    for (const [key, pending] of Object.entries(this.state.pending)) {
      if (pending.deviceId === id) this.complete(key, 'interrupted');
    }
  }
  private interruptAll() { for (const key of Object.keys(this.state.pending)) this.complete(key, 'interrupted'); }

  async saveDevice(input: DeviceInput, id?: string) {
    const device = await this.repository.saveDevice(input, id);
    const devices = id ? this.state.devices.map(d => d.id === id ? device : d) : [...this.state.devices, device];
    this.update({ devices, selectedId: device.id, runtime: { ...this.state.runtime,
      [device.id]: this.state.runtime[device.id] ?? emptyRuntime() } });
    if (!id) {
      if (this.state.connection === 'connected') this.subscribeDevice(device);
      else if (this.state.settings?.autoConnect && !this.userDisconnected && !this.transport) this.connect();
    }
    await this.refreshHistory();
    return device;
  }
  async deleteDevice(id: string) {
    const device = this.state.devices.find(d => d.id === id);
    if (!device) return;
    this.deleting.add(id);
    try {
      this.interruptDevice(id);
      await this.repository.deleteDevice(id);
      this.transport?.unsubscribe(subscriptionTopics(device));
      const devices = this.state.devices.filter(d => d.id !== id), runtime = { ...this.state.runtime };
      delete runtime[id];
      this.update({ devices, runtime, selectedId: this.state.selectedId === id ? devices[0]?.id ?? null : this.state.selectedId });
      if (!devices.length) this.stop();
      await this.refreshHistory();
    } finally { this.deleting.delete(id); }
  }
  async saveSettings(settings: Settings) {
    const saved = await this.repository.saveSettings(settings);
    this.stop();
    this.update({ settings: saved });
    this.userDisconnected = false;
    this.connect();
  }
  async clearHistory() {
    this.interruptAll();
    await this.repository.clearHistory();
    await this.refreshHistory();
  }
  async selectDevice(id: string) {
    if (!this.state.devices.some(d => d.id === id)) return;
    this.update({ selectedId: id });
    await this.refreshHistory();
  }
  async refreshHistory() {
    const id = this.state.selectedId;
    const [history, counts] = await Promise.all([id ? this.repository.history(id) : [], this.repository.counts()]);
    // ไม่เขียนผลจากบอร์ดเก่าทับ history ของบอร์ดที่เพิ่งเลือก
    this.update({ ...(id === this.state.selectedId ? { history } : {}), counts });
  }
  dispose() {
    this.stop();
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.listeners.clear();
  }
}
