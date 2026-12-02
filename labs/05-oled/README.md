# แล็บ 05 · แสดงผลบน OLED

[← แล็บก่อนหน้า](../04-led-relay/README.md) · [สารบัญ](../../README.md) · [แล็บถัดไป →](../06-buttons/README.md)

**เป้าหมาย** แสดงข้อความ ล้างจอ และเขียนข้อความใหม่บน OLED I²C ขนาด 128×64

## 1. ต่อจอและเลือกไลบรารี

ถอดไฟจากแล็บก่อนหน้า จอในใบงานเป็นจอ I²C สี่ขาที่รองรับการจ่ายไฟ 3.3 V ใช้ `SDA` ส่งข้อมูลและ `SCL` กำกับจังหวะ

| ขาจอ | ESP32-S3 | ESP32-WROOM-32 |
| --- | --- | --- |
| VCC | 3V3 | 3V3 |
| GND | GND | GND |
| SDA | GPIO8 | GPIO21 |
| SCL | GPIO9 | GPIO22 |

เปิด Library Manager ค้นหาตามชนิดชิปของจอ เลือก **Install all** เมื่อตัวติดตั้งถามถึง dependencies

| ชนิดจอ | ไลบรารี | ค่าใน sketch |
| --- | --- | --- |
| SH1106 / SH1106G | Adafruit SH110X | `#define USE_SH1106 1` |
| SSD1306 | Adafruit SSD1306 | `#define USE_SH1106 0` |

ดูชนิดชิปจากคู่มือหรือชื่อรุ่น จอคนละชนิดอาจตอบที่ I²C address เดียวกัน

## 2. แสดงข้อความแรก

เปิด [OledHello.ino](code/OledHello/OledHello.ino) เลือกไลบรารีด้วย `USE_SH1106` แล้ว Upload ควรเห็น `Hello!`

| คำสั่ง | ทำอะไร |
| --- | --- |
| `screen.begin(...)` | เริ่มการทำงานของจอตามไดรเวอร์และที่อยู่ |
| `screen.setTextSize(2)` / `setTextColor(...)` | ตั้งขนาดตัวอักษรและสีพิกเซล |
| `screen.setCursor(0, 0)` | วางจุดเริ่มเขียนที่มุมบนซ้าย พิกัดคือ `x, y` |
| `screen.println("Hello!")` | เขียนข้อความลงหน่วยความจำภาพท้องถิ่น |
| `screen.clearDisplay()` | ล้างหน่วยความจำภาพ |
| `screen.display()` | ส่งภาพที่เตรียมไว้ไปให้จอแสดงจริง |

## 3. ล้างและเปลี่ยนข้อความ

1. ในฟังก์ชัน `showText()` คงลำดับ **ล้าง → ตั้งตำแหน่ง → พิมพ์ → ส่งภาพ** ลองเปลี่ยนข้อความที่เรียกจาก `setup()` เป็น `Lab 05` แล้วอัปโหลดใหม่
2. เปิด [OledCycle.ino](code/OledCycle/OledCycle.ino) และตั้ง `USE_SH1106` เหมือนเดิม ตัวอย่างต่อยอดให้ `loop()` แสดง `Hello!` ล้างด้วย `screen.clearDisplay()` ตามด้วย `screen.display()` แล้วเขียน `ESP32` ควรเห็นข้อความสลับและมีช่วงจอว่างสั้น ๆ
3. ลองเปลี่ยน `screen.setCursor(0, 0)` เป็น `screen.setCursor(8, 16)` แล้วดูว่าข้อความขยับไปทางไหน

ถ้าจอมืด เปิด Serial Monitor ที่ 115200 แล้วกด EN/RESET ถ้าขึ้น `OLED address did not respond` ให้ตรวจ SDA/SCL, VCC และ GND แล้วลอง `OLED_ADDRESS = 0x3D` หากคู่มือจอระบุไว้ ถ้า address ตอบแต่ภาพแปลก ให้ตรวจว่าติดตั้งและเลือกไดรเวอร์ตรงกับชิปจอ

**ส่งงาน** ถ่ายรูปข้อความที่แก้เอง และบอกว่าคำสั่งไหนทำให้ข้อความขึ้นบนจอจริง

[Adafruit SH110X](https://github.com/adafruit/Adafruit_SH110x) · [Adafruit SSD1306](https://github.com/adafruit/Adafruit_SSD1306)
