# แล็บ 08 · เชื่อมต่อ Wi‑Fi

[← แล็บก่อนหน้า](../07-ultrasonic/README.md) · [สารบัญ](../../README.md) · [แล็บถัดไป →](../09-mqtt/README.md)

**เป้าหมาย** ให้ ESP32 เข้าเครือข่าย Wi‑Fi เป็นอุปกรณ์ลูกข่าย แล้วดูชื่อเครือข่ายและ IP ผ่าน Serial Monitor

## 1. ตั้งค่าเครือข่าย

1. ใช้ Wi‑Fi 2.4 GHz ที่ผู้สอนจัดให้ หรือฮอตสปอตมือถือที่เปิดโหมด 2.4 GHz เลือกเครือข่ายที่เข้าได้ด้วยรหัส Wi‑Fi โดยไม่ต้องล็อกอินผ่านหน้าเว็บ
2. ในโฟลเดอร์ [WifiStatus](code/WifiStatus) คัดลอก [secrets.example.h](code/WifiStatus/secrets.example.h) เป็น `secrets.h` ไว้ข้างไฟล์ `.ino` สำหรับขั้นนี้ยังใช้แค่ USB
3. เปิด `secrets.h` ใน IDE หรือโปรแกรมแก้ข้อความ ใส่ชื่อเครือข่ายใน `WIFI_SSID` และรหัส Wi‑Fi ใน `WIFI_PASSWORD` ภายในเครื่องหมายคำพูด

เก็บ `secrets.h` ไว้บนเครื่อง ไฟล์อยู่ใน `.gitignore` ตอนส่งงานให้ใช้ภาพผล Serial หรือส่งตัวอย่างที่เว้นค่ารหัสผ่าน

## 2. อ่านสถานะ

เปิด [WifiStatus.ino](code/WifiStatus/WifiStatus.ino) แล้ว Upload เปิด Serial Monitor ที่ 115200

| คำสั่ง | อ่านอย่างไร |
| --- | --- |
| `#include <WiFi.h>` | ใช้คำสั่ง Wi‑Fi จากแพ็กเกจบอร์ด ESP32 |
| `WiFi.mode(WIFI_STA)` และ `WiFi.begin(...)` | ตั้งให้บอร์ดเป็นลูกข่าย แล้วเริ่มเชื่อมต่อ |
| `WiFi.status() == WL_CONNECTED` | ตรวจว่าบอร์ดเชื่อมต่อสำเร็จหรือยัง |
| `WiFi.SSID()` และ `WiFi.localIP()` | อ่านชื่อเครือข่ายและ IP ของบอร์ด |

ถ้าต่อสำเร็จจะเห็น `Wi-Fi connected`, ชื่อเครือข่าย และ `IP:` ตามด้วยเลข เช่น `192.168.1.25` ถ้าขึ้น `Waiting for Wi-Fi` ต่อเนื่อง ให้ตรวจชื่อและรหัส รวมถึงย่าน 2.4 GHz แล้ว Reset

**ลงมือ** เมื่อเชื่อมต่อแล้ว ลองปิดและเปิดฮอตสปอตทดลองอีกครั้ง สังเกตว่า Serial เปลี่ยนจากรอเชื่อมต่อกลับเป็นแสดง IP ได้หรือไม่

[คู่มือ Arduino-ESP32 Wi‑Fi](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/wifi.html)
