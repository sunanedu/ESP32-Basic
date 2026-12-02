import mqtt, { type MqttClient } from 'mqtt';
import type { Settings } from '../domain/models';
import type { Transport, TransportEvents } from './transport';

// MQTT.js exports เลือก browser-compatible bundle สำหรับ React Native ผ่าน Metro
export class MqttTransport implements Transport {
  private client?: MqttClient;
  constructor(private settings: Settings) {}
  start(events: TransportEvents) {
    const s = this.settings;
    const client = mqtt.connect(`wss://${s.host}:${s.port}${s.path}`, {
      clientId: `rn_${s.installationId}`, protocolVersion: 4, clean: true,
      queueQoSZero: false, resubscribe: false, reconnectPeriod: 2000,
      connectTimeout: 12_000, keepalive: 15, manualConnect: true,
      forceNativeWebSocket: true,
    });
    this.client = client;
    client.on('connect', () => events.connected());
    client.on('offline', () => events.disconnected());
    client.on('close', () => events.disconnected());
    client.on('error', (error: Error) => events.error(error));
    client.on('message', (topic, payload, packet) => {
      // ไม่แปลง payload ขนาดใหญ่ที่เกินขอบเขตให้ UI ประมวลผล
      events.packet({ topic, text: payload.byteLength <= 1024 ? payload.toString('utf8') : '',
        byteLength: payload.byteLength, retained: !!packet.retain });
    });
    client.connect();
  }
  subscribe(topics: string[], callback: (error?: Error) => void) {
    if (!this.client?.connected) { callback(new Error('ยังไม่เชื่อมต่อ broker')); return; }
    this.client.subscribe(topics, { qos: 0 }, (error, granted) => {
      const rejected = granted?.some(item => Number(item.qos) >= 128);
      callback(error ?? (rejected ? new Error('Broker ไม่อนุญาต subscription') : undefined));
    });
  }
  unsubscribe(topics: string[]) { if (this.client?.connected) this.client.unsubscribe(topics); }
  publish(topic: string, payload: string, callback: (error?: Error) => void) {
    if (!this.client?.connected) { callback(new Error('ขาดการเชื่อมต่อ')); return; }
    this.client.publish(topic, payload, { qos: 0, retain: false }, error => callback(error ?? undefined));
  }
  end() {
    const client = this.client;
    this.client = undefined;
    if (client) { client.removeAllListeners(); client.end(true); }
  }
}
