import { requireNativeModule } from 'expo-modules-core';
import type { Broker, Device, DeviceState, ProvisionEvent } from './models';
type Subscription = { remove(): void };
interface SecurityNative {
  listBrokers(): Promise<Broker[]>;
  probeBroker(id: string): Promise<boolean>;
  saveBroker(json: string): Promise<Broker>;
  deleteBroker(id: string): Promise<boolean>;
  listDevices(): Promise<Device[]>;
  scanBle(): Promise<void>;
  cancelPairing(): Promise<void>;
  provision(json: string): Promise<{ handle: string; deviceId: string; migration: boolean }>;
  connect(handle: string, candidate: boolean): Promise<boolean>;
  disconnectAll(): Promise<boolean>;
  setRelay(handle: string, channel: number, value: boolean): Promise<boolean>;
  commitBroker(handle: string): Promise<boolean>;
  rollbackBroker(handle: string): Promise<boolean>;
  forgetDevice(handle: string): Promise<boolean>;
  renameDevice(handle: string, label: string): Promise<boolean>;
  secretScreen(enabled: boolean): Promise<void>;
  selfTest(): Promise<{ hkdf: boolean; aesGcm: boolean; rejectTag: boolean; srpPacket: boolean; native: boolean; time: number }>;
  addListener(name: 'onState', listener: (value: DeviceState) => void): Subscription;
  addListener(name: 'onProvision', listener: (value: ProvisionEvent) => void): Subscription;
  addListener(name: 'onDiagnostic', listener: (value: { code: string; handle?: string }) => void): Subscription;
}
// Native module is required. Expo Go / a missing module must fail visibly, never downgrade to MQTT.js.
export const security = requireNativeModule<SecurityNative>('HomeGuardSecurity');
