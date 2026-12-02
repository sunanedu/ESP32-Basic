import mqtt from 'mqtt';
import { createInterface } from 'node:readline';
import { randomBytes } from 'node:crypto';
import process from 'node:process';
import console from 'node:console';
import { setInterval, clearInterval } from 'node:timers';

const id = process.argv[2] ?? `lab-sim-${randomBytes(4).toString('hex')}`;
if (!/^[A-Za-z0-9-]{1,24}$/.test(id)) throw new Error('ID ต้องมี 1–24 ตัวอักษรอังกฤษ/เลข/ขีดกลาง');
const prefix = `home/${id}`;
const client = mqtt.connect('wss://broker.emqx.io:8084/mqtt', {
  clientId: `sim_${randomBytes(8).toString('hex')}`, protocolVersion: 4,
  clean: true, queueQoSZero: false, reconnectPeriod: 2000, connectTimeout: 12000,
  will: { topic: `${prefix}/status`, payload: 'offline', qos: 0, retain: true },
});
const relays = { 1: 'OFF', 2: 'OFF' };
let invalid = false, silent = false, report = true;
const started = Date.now();
const log = (event, extra = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), event, ...extra }));
function sensor() {
  if (!client.connected || silent) return;
  const payload = JSON.stringify({ temp: invalid ? null : 28, hum: invalid ? null : 61,
    valid: !invalid, uptime: Math.floor((Date.now() - started) / 1000), age_s: invalid ? 5 : 0 });
  client.publish(`${prefix}/sensor`, payload, { qos: 0, retain: false });
}
function states() {
  if (!client.connected || silent || !report) return;
  for (const ch of [1, 2]) client.publish(`${prefix}/relay/${ch}/state`, relays[ch], { qos: 0, retain: true });
}
client.on('connect', () => {
  client.publish(`${prefix}/status`, 'online', { retain: true });
  client.subscribe([`${prefix}/relay/1/set`, `${prefix}/relay/2/set`], { qos: 0 });
  states(); sensor();
  log('ready', { id, prefix, note: 'MQTT protocol simulator — ไม่ใช่ ESP32 hardware' });
});
client.on('message', (topic, payload) => {
  const channel = topic === `${prefix}/relay/1/set` ? 1 : topic === `${prefix}/relay/2/set` ? 2 : 0;
  const value = payload.toString();
  if (!channel || !['ON', 'OFF'].includes(value)) return;
  relays[channel] = value;
  log('command', { topic, value });
  states();
});
client.on('error', error => log('error', { message: error.message }));
const sensorTimer = setInterval(sensor, 5000), stateTimer = setInterval(states, 10000);
function quit() {
  clearInterval(sensorTimer); clearInterval(stateTimer);
  if (client.connected) client.publish(`${prefix}/status`, 'offline', { retain: true },
    () => client.end(false, () => process.exit(0)));
  else { client.end(true); process.exit(0); }
}
createInterface({ input: process.stdin }).on('line', line => {
  if (line === 'invalid') invalid = true;
  if (line === 'valid') invalid = false;
  if (line === 'silent') silent = true;
  if (line === 'resume') silent = false;
  if (line === 'no-report') report = false;
  if (line === 'report') report = true;
  if (line === 'quit') { quit(); return; }
  sensor(); states(); log('mode', { invalid, silent, report });
});
process.on('SIGINT', quit);
process.on('SIGTERM', quit);
