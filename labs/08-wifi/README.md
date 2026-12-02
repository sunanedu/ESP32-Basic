# แล็บ 08 · เชื่อมต่อ Wi‑Fi

[← แล็บก่อนหน้า](../07-ultrasonic/README.md) · [สารบัญ](../../README.md) · [แล็บถัดไป →](../09-mqtt/README.md)

**เป้าหมาย** ให้ ESP32 เข้าเครือข่าย Wi‑Fi แล้วดูชื่อเครือข่ายและ IP จาก Arduino IDE

![คอมพิวเตอร์อ่าน Serial จาก ESP32 ผ่าน USB และ ESP32 ต่อเราเตอร์หรือฮอตสปอตผ่าน Wi-Fi 2.4 GHz](images/wifi-usb-serial.png)

## ขั้นที่ 1 · เตรียมชื่อ Wi‑Fi และเสียบบอร์ด

1. ถอดไฟจากแล็บก่อนหน้า ถอดเซนเซอร์ออก แล้วเสียบบอร์ดกับคอมด้วยสาย USB data
2. จดชื่อและรหัสผ่านของ Wi‑Fi **2.4 GHz** ที่ผู้สอนให้ หรือเปิดฮอตสปอตของมือถือในย่าน 2.4 GHz เลือกเครือข่ายที่ใช้รหัส Wi‑Fi โดยไม่ต้องเปิดเว็บเพื่อเข้าระบบ

## ขั้นที่ 2 · สร้างไฟล์ secrets.h และกรอกข้อมูล

1. ใน **File Explorer** เปิดโฟลเดอร์ [WifiStatus](code/WifiStatus) ที่มี `WifiStatus.ino` และ `secrets.example.h` ถ้า Windows ซ่อนนามสกุลไฟล์ ให้เปิด **View → File name extensions** ใน Windows 10
2. คลิก `secrets.example.h` กด **Ctrl+C → Ctrl+V** จากนั้นเลือกไฟล์สำเนา กด **F2** แล้วตั้งชื่อ **`secrets.h`**
3. คลิกขวาที่ `secrets.h` เลือก **Open with → Notepad** เติมชื่อ Wi‑Fi ในเครื่องหมายคำพูดหลัง `WIFI_SSID` และเติมรหัสหลัง `WIFI_PASSWORD` แล้วกด **Ctrl+S** ตัวอย่างนี้ใช้ข้อมูลสมมติ

   ```cpp
   const char WIFI_SSID[] = "ClassWiFi";
   const char WIFI_PASSWORD[] = "example-password";
   ```

เก็บ `secrets.h` ไว้ข้าง `.ino` บนเครื่อง ไฟล์นี้อยู่ใน `.gitignore` ใช้ภาพ Serial Monitor ตอนส่งงาน

## ขั้นที่ 3 · อัปโหลดและดู IP

1. เปิด Arduino IDE กด **File → Open…** แล้วเลือก [WifiStatus.ino](code/WifiStatus/WifiStatus.ino)
2. เลือกรุ่นบอร์ดใน **Tools → Board** และ COM ใน **Tools → Port** แล้วคลิก **Upload (→)**
3. เมื่อขึ้น **Done uploading** ให้เปิด **Tools → Serial Monitor** และเลือก **115200 baud** รอให้ขึ้น `Wi-Fi connected` ตามด้วย `SSID:` และ `IP:` ตัวเลข IP และชื่อเครือข่ายของกลุ่มจะแตกต่างจากภาพด้านบน

| โค้ดที่เห็น | หน้าที่ |
| --- | --- |
| `#include <WiFi.h>` | นำคำสั่ง Wi‑Fi จากแพ็กเกจบอร์ด ESP32 มาใช้ |
| `WiFi.mode(WIFI_STA)` แล้ว `WiFi.begin(...)` | ตั้งให้บอร์ดเป็นลูกข่ายแล้วเริ่มเชื่อมต่อ |
| `WiFi.status() == WL_CONNECTED` | ตรวจว่าเชื่อมต่อแล้ว |
| `WiFi.SSID()` และ `WiFi.localIP()` | อ่านชื่อเครือข่ายและ IP |

## ขั้นที่ 4 · ลองตัดการเชื่อมต่อแล้วต่อกลับ

1. ปิดฮอตสปอตทดลอง รอให้ Serial Monitor แสดง `Waiting for Wi-Fi`
2. เปิดฮอตสปอตเดิมอีกครั้ง รอให้แสดง `Wi-Fi connected` และ IP
3. ถ้าขึ้น `Waiting for Wi-Fi` ตลอด ให้เทียบชื่อและรหัสใน `secrets.h` กับเครือข่ายจริง ตรวจว่าเป็น 2.4 GHz แล้วกด **Upload** ใหม่ถ้าแก้ไฟล์

**ส่งงาน** แนบภาพ Serial Monitor ที่เห็นสถานะเชื่อมต่อสำเร็จ

[คู่มือ Arduino-ESP32 Wi‑Fi](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/wifi.html)
