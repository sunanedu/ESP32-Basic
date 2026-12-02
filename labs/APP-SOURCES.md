# ที่มาของแอป Android และซอร์สอ้างอิง

| ใบงาน | แหล่งต้นทาง | สิ่งที่นำมาใช้ |
| --- | --- | --- |
| [10 · Smart Home](10-app/README.md) | `ESP32-LAB/labs/lab07-smart-home-project` | React Native/Expo 1.0.1, เฟิร์มแวร์ `lab07_smart_home`, ตัวจำลอง MQTT, สคริปต์ build และภาพหน้าจอต้นทาง |
| [11 · S3 HomeGuard](11-secure-app/README.md) | `ESP32-LAB/labs/lab09-secure-homeguard` | ซอร์ส HomeGuard 2.1.3, โมดูล Kotlin, ESP-IDF Security2 firmware, สคริปต์ build และภาพประกอบต้นทาง |

นำเข้าจากสำเนาในเครื่องที่ฐาน commit `3bb69be54bcfef135c2c0f0d789f4ad3daadbba2` โดยใช้การแก้ไข UI และปลั๊กอิน fullscreen ของ HomeGuard 2.1.3 ที่อยู่ใน working copy ผู้สอนด้วย [repository ต้นทาง](https://github.com/sunanedu/ESP32-LAB-INSTRUCTOR)

- ซอร์สและภาพที่นำเข้าจาก ESP32-LAB ใช้ [GPL-3.0 ต้นทาง](LICENSE-ESP32-LAB.txt) และคงประกาศของ Expo ไว้ใน [Smart Home mobile/LICENSE](10-app/mobile/LICENSE) กับ [HomeGuard mobile/LICENSE](11-secure-app/mobile/LICENSE) ดู [ซอฟต์แวร์จากภายนอกใน HomeGuard](11-secure-app/mobile/THIRD_PARTY.md) และ [ไลบรารีเฟิร์มแวร์](11-secure-app/code/lab09_s3_homeguard/THIRD_PARTY.md)
- Smart Home ในคอร์สนี้อัปเดต MQTT.js เป็น 5.17.0 และเพิ่มตัวเลือกไดรเวอร์ SH1106 ในเฟิร์มแวร์เพื่อใช้จอจากแล็บ 05 [MQTT.js 5.17.0](https://github.com/mqttjs/MQTT.js/releases/tag/v5.17.0)
- ภาพหน้าจอเป็นหลักฐานจาก **ต้นทาง** Smart Home ใช้ภาพจากรอบ Android/ESP32-S3 และ HomeGuard ใช้ภาพ UI 2.1.3 ผลจับคู่ BLE และ GPIO จากรุ่น 2.0.5 เป็นคนละรอบกับภาพหน้าแอปรุ่น 2.1.3 ผู้เรียนเก็บผลของตนเองในแต่ละขั้น
