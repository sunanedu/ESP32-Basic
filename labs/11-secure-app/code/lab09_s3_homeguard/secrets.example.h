#pragma once
// คัดลอกเป็น secrets.h เฉพาะเครื่อง ไม่ commit ไฟล์จริง
// เมื่อจับคู่สำเร็จ ใช้ Wi-Fi/broker ที่ส่งผ่าน Security2 และบันทึกใน NVS แทน
constexpr char QA_WIFI_SSID[] = "";
constexpr char QA_WIFI_PASSWORD[] = "";
constexpr bool HG_BARE_BOARD = true;   // ใช้ปุ่ม BOOT0 บนบอร์ด; ไม่มีโมดูล DHT/OLED/Relay
constexpr bool HG_WITH_DHT = false;
constexpr bool HG_WITH_OLED = false;
constexpr bool HG_RELAY_ACTIVE_LOW = true;
