import type { Settings } from '../domain/models';

export interface Packet { topic: string; text: string; byteLength: number; retained: boolean }
export interface TransportEvents {
  connected(): void;
  disconnected(): void;
  error(error: Error): void;
  packet(packet: Packet): void;
}
export interface Transport {
  start(events: TransportEvents): void;
  subscribe(topics: string[], callback: (error?: Error) => void): void;
  unsubscribe(topics: string[]): void;
  publish(topic: string, payload: string, callback: (error?: Error) => void): void;
  end(): void;
}
export type TransportFactory = (settings: Settings) => Transport;
