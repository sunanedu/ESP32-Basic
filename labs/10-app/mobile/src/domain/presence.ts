import type { Channel, ConnectionState, DeviceRuntime, PendingCommand } from './models';

export const FRESH_MS = 15_000;
export const COMMAND_TIMEOUT_MS = 8_000;
export const sensorFresh = (runtime: DeviceRuntime, now: number) =>
  runtime.sensorInSession && runtime.sensorSeenAt !== null && now - runtime.sensorSeenAt < FRESH_MS;
export function presence(runtime: DeviceRuntime, connection: ConnectionState, now: number) {
  if (runtime.status === 'offline') return 'offline';
  if (connection !== 'connected') return runtime.lastLiveSeen !== null ? 'stale' : 'unknown';
  if (runtime.lastLiveSeen === null || !runtime.subscribed) return 'unknown';
  return now - runtime.lastLiveSeen < FRESH_MS ? 'online' : 'stale';
}
export function canSend(runtime: DeviceRuntime, connection: ConnectionState, now: number,
  channel: Channel, pending?: PendingCommand): boolean {
  return presence(runtime, connection, now) === 'online' && !!runtime.relayInSession[channel] &&
    !!runtime.relays[channel] && !pending;
}
