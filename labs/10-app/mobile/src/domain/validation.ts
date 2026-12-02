import type { DeviceInput, IconKey, Settings } from './models';

const icons: IconKey[] = ['home', 'thermometer', 'water', 'plug'];
export function validateDevice(input: DeviceInput): DeviceInput {
  const clean = { ...input, name: input.name.trim(), room: input.room.trim(),
    studentId: input.studentId.trim(), relay1Label: input.relay1Label.trim(),
    relay2Label: input.relay2Label.trim() };
  if (!clean.name || clean.name.length > 40) throw new Error('ชื่ออุปกรณ์ต้องมี 1–40 ตัวอักษร');
  if (clean.room.length > 40) throw new Error('ห้อง / พื้นที่ต้องไม่เกิน 40 ตัวอักษร');
  if (!/^[A-Za-z0-9-]{1,24}$/.test(clean.studentId)) {
    throw new Error('STUDENT_ID ใช้ตัวอักษรอังกฤษ ตัวเลข หรือขีดกลาง 1–24 ตัว');
  }
  if (!icons.includes(clean.iconKey)) throw new Error('กรุณาเลือกไอคอนอุปกรณ์');
  if (![clean.relay1Label, clean.relay2Label].every(v => v.length > 0 && v.length <= 30)) {
    throw new Error('ชื่อ Relay แต่ละช่องต้องมี 1–30 ตัวอักษร');
  }
  return clean;
}

export function validateSettings(input: Settings): Settings {
  const clean = { ...input, host: input.host.trim(), path: input.path.trim() };
  // รับ host เท่านั้น ไม่ให้ protocol/credential/port ปะปนในช่อง host
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/.test(clean.host) ||
      clean.host.includes('..')) throw new Error('Host ต้องเป็นชื่อโดเมนหรือ IPv4 ไม่ใส่ wss:// หรือ port');
  if (!Number.isInteger(clean.port) || clean.port < 1 || clean.port > 65535) {
    throw new Error('Port ต้องเป็นจำนวนเต็ม 1–65535');
  }
  if (!/^\/[A-Za-z0-9/_-]*$/.test(clean.path) || clean.path.length > 120) {
    throw new Error('Path ต้องเริ่มด้วย / เช่น /mqtt และไม่มีช่องว่าง');
  }
  return clean;
}
