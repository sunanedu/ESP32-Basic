export type Broker = { id: string; label: string; host: string; port: number; transport: 'tls' | 'wss'; path: string; mode: 'public-lab' | 'private'; hasCredentials: boolean };
export type Device = { handle: string; deviceId: string; label: string; brokerId: string; pairedAt: number; pendingBroker: boolean };
export type DeviceState = { handle: string; connected: boolean; authenticated: boolean; relay1: boolean | null; relay2: boolean | null; temperature: number | null; humidity: number | null; sensorValid: boolean; sensorAgeMs: number; pending: boolean; candidate: boolean; error: string };
export type ProvisionEvent = { stage: string; code?: string; name?: string; address?: string; service?: string; rssi?: number };
export type PairRequest = { transport: 'ble' | 'softap'; deviceId: string; label: string; address: string; service: string; apSsid: string; apPassword: string; srpUsername: string; srpPassword: string; wifiSsid: string; wifiPassword: string; brokerId: string; deviceUsername: string; devicePassword: string; handle?: string };
export type PublicEvent = { code: string; handle?: string; time: number };

export function canControl(state?: DeviceState): boolean {
  return state?.authenticated === true && state.connected && !state.pending && !state.candidate;
}
export function validUuid(value: string): boolean { return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value); }
export function validatePair(req: PairRequest): string | null {
  if (!validUuid(req.deviceId)) return 'กรอก Device UUIDv4 จาก OLED หรือ Serial ให้ครบ';
  if (!req.label.trim() || req.label.length > 60) return 'ตั้งชื่ออุปกรณ์ไม่เกิน 60 ตัวอักษร';
  if (!req.brokerId) return 'เลือกโปรไฟล์ broker';
  if (!req.srpUsername || req.srpPassword.length < 16) return 'กรอก Security2 username และรหัสเฉพาะอุปกรณ์อย่างน้อย 16 ตัว';
  if (req.transport === 'ble' && (!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(req.address) || !/^[0-9a-f-]{36}$/i.test(req.service))) return 'เลือกอุปกรณ์ BLE พร้อม Service UUID';
  if (req.transport === 'softap' && (!req.apSsid || req.apPassword.length < 8)) return 'กรอกชื่อ Wi-Fi ชั่วคราวและรหัสอย่างน้อย 8 ตัว';
  if (!req.handle && (!req.wifiSsid || req.wifiSsid.length > 32 || req.wifiPassword.length > 63)) return 'กรอก Wi-Fi บ้านที่จะให้อุปกรณ์ใช้งาน (SSID ไม่เกิน 32 และรหัสไม่เกิน 63 ตัว)';
  return null;
}
export function publicHeader(device: Pick<Device, 'deviceId'>, broker: Broker): string {
  if (!validUuid(device.deviceId) || !/^[a-zA-Z0-9.-]{1,253}$/.test(broker.host)) throw new Error('INVALID_PUBLIC_CONFIG');
  return `// S3 HomeGuard PUBLIC config only; install trusted CA and pair locally.\n#pragma once\n#define HOMEGUARD_DEVICE_ID "${device.deviceId}"\n#define HOMEGUARD_MQTT_HOST "${broker.host}"\n#define HOMEGUARD_MQTT_TLS_PORT ${broker.port}\n#define HOMEGUARD_OLED_SDA 8\n#define HOMEGUARD_OLED_SCL 9\n#define HOMEGUARD_RELAY1 16\n#define HOMEGUARD_RELAY2 17\n#define HOMEGUARD_REQUIRE_LOCAL_PAIRING 1\n`;
}
export function errorText(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  const messages: Record<string,string> = {
    SCREEN_LOCK_REQUIRED: 'ตั้งค่าล็อกหน้าจอโทรศัพท์ก่อนใช้งาน', UNLOCK_CANCELLED: 'ยกเลิกการยืนยันตัวตน',
    PAIRING_BUSY: 'กำลังจับคู่อีกอุปกรณ์อยู่', PAIRING_CANCELLED: 'ยกเลิกการจับคู่แล้ว', PAIRING_TIMEOUT: 'หมดเวลา 120 วินาที กดปุ่มบน ESP เพื่อเริ่มใหม่',
    BLUETOOTH_OFF: 'เปิด Bluetooth ก่อนค้นหา', SECURITY2_PATCH1_REQUIRED: 'เฟิร์มแวร์ต้องรองรับ Security2 patch1',
    BLE_DISCOVERY_TIMEOUT: 'อ่านบริการ Bluetooth ไม่สำเร็จภายใน 20 วินาที ตรวจหน้าต่างจับคู่ที่ ESP แล้วลองใหม่',
    LOCAL_CONNECTION_LOST: 'การเชื่อมต่อใกล้ตัวขาดหรืออ่านบริการไม่ได้ ตรวจว่าบอร์ดยังอยู่ในหน้าต่างจับคู่',
    DEVICE_ID_MISMATCH: 'Device UUID ไม่ตรงกับบอร์ดที่ยืนยันตัวตน', PAIRING_COOLDOWN: 'ลองผิดหลายครั้ง รอ 30 วินาทีแล้วเริ่มใหม่',
    SEPARATE_DEVICE_CREDENTIALS_REQUIRED: 'Private broker ต้องมีบัญชี ESP แยกจากบัญชีโทรศัพท์',
    BROKER_IN_USE: 'ยังมีอุปกรณ์ใช้ broker นี้อยู่', BROKER_IN_USE_CREATE_NEW_PROFILE: 'สร้างโปรไฟล์ใหม่แล้วย้ายอุปกรณ์เพื่อเปลี่ยน broker',
    DEVICE_NOT_AUTHENTICATED: 'ยังไม่มีเซสชันที่ยืนยันตัวตน', UNLOCK_REQUIRED: 'ยืนยันตัวตนบนโทรศัพท์เพื่อเปิดเซสชันใหม่',
    SECURE_OPERATION_FAILED: 'ทำรายการไม่สำเร็จ ตรวจเฟิร์มแวร์ รหัสเฉพาะอุปกรณ์ และการเชื่อมต่อ แล้วลองใหม่',
      SRP_PACKET_BUILD_FAILED: 'แอปสร้างแพ็กเกตยืนยันตัวตนไม่ได้ เปิดหน้าความปลอดภัยแล้วกดทดสอบ crypto ในโทรศัพท์',
      SRP_CHALLENGE_REJECTED: 'บอร์ดปฏิเสธขั้นเริ่มยืนยันตัวตน ตรวจ username และรอบจับคู่บน Serial หรือ OLED',
      SRP_PROOF_REJECTED: 'ตรวจหลักฐานยืนยันตัวตนไม่ผ่าน ตรวจว่ารหัสและอุปกรณ์ตรงกับหน้าต่างจับคู่รอบปัจจุบัน',
      SRP_RESPONSE_INVALID: 'แอปอ่านคำตอบยืนยันตัวตนจากบอร์ดไม่ได้ ตรวจรุ่นเฟิร์มแวร์และ APK',
  };
  const safeCode = /^[A-Z][A-Z0-9_]{1,63}$/.test(code) ? code : 'UNKNOWN_ERROR';
  return `${messages[code] ?? 'ทำรายการไม่สำเร็จ ตรวจข้อมูลและการเชื่อมต่อแล้วลองใหม่'} (${safeCode})`;
}
