# แล็บ 09 · ส่งและรับ MQTT ด้วย MQTTX

[← แล็บก่อนหน้า](../08-wifi/README.md) · [สารบัญ](../../README.md) · [แล็บถัดไป →](../10-app/README.md)

**เป้าหมาย** ใช้ MQTTX ส่งคำสั่งถึง LED และอ่านสถานะที่ ESP32 ส่งกลับ

## 1. รู้จัก MQTT จากข้อความสองทาง

**Broker** รับและส่งต่อข้อความ ส่วน **client** เช่น ESP32 และ MQTTX ใช้ `publish` เพื่อส่ง และ `subscribe` เพื่อรอฟังตามหัวข้อหรือ **topic** ตัวอย่างนี้ใช้บริการฟรีของ EMQX ที่ `broker.emqx.io` และใช้แอป MQTTX Desktop เป็นเครื่องมือส่งและดูข้อความ [บริการ EMQX](https://www.emqx.com/en/mqtt/public-mqtt5-broker) · [คู่มือ MQTTX](https://mqttx.app/docs/get-started)

ตั้งชื่อกลุ่มความยาว 1–32 ตัว ใช้อักษรอังกฤษตัวเล็ก ตัวเลข หรือขีดกลาง เช่น `room2-a8f3` ให้ต่างจากกลุ่มอื่น ชื่อนี้อยู่ใน topic ทั้งสองทาง

| ทิศทาง | Topic ตัวอย่าง | ข้อความ |
| --- | --- | --- |
| MQTTX → ESP32 | `esp32-basic/room2-a8f3/led/set` | `ON`, `OFF` หรือ `STATUS` |
| ESP32 → MQTTX | `esp32-basic/room2-a8f3/led/state` | `ON` หรือ `OFF` |

Broker เป็นบริการสาธารณะ ทุกคนอาจเห็นหรือส่งข้อความเข้าหัวข้อของเราได้ ใช้กับ LED แรงดันต่ำเท่านั้น และใช้ข้อความทดลองโดยไม่ส่งรหัสผ่านหรือข้อมูลส่วนตัว

## 2. เตรียม ESP32

1. ต่อ **LED ภายนอก** ตาม [แล็บ 04 ขั้นที่ 1](../04-led-relay/README.md#1-ต่อและสั่ง-led) ใช้ GPIO5 สำหรับ S3 หรือ GPIO16 สำหรับ WROOM-32 ผ่านตัวต้านทานไปยัง LED แล้วต่อขั้วลบที่ GND
2. ใน Arduino IDE เปิด Library Manager แล้วติดตั้ง **PubSubClient** โดย Nick O'Leary
3. ในโฟลเดอร์ [MqttLed](code/MqttLed) คัดลอก [secrets.example.h](code/MqttLed/secrets.example.h) เป็น `secrets.h` ใส่ `WIFI_SSID` และ `WIFI_PASSWORD` ตามแล็บ 8 ส่วน `GROUP_ID` ใส่ชื่อกลุ่มที่ตั้งไว้
4. อัปโหลด [MqttLed.ino](code/MqttLed/MqttLed.ino) เปิด Serial Monitor ที่ 115200 ให้เห็น `MQTT connected` และชื่อ topic ทั้งสองรายการ

`mqtt.subscribe()` เริ่มฟังหัวข้อคำสั่ง `mqtt.loop()` คอยรับข้อความเข้า และเรียก `handleMessage()` เมื่อมีข้อมูล ฟังก์ชันนี้ใช้ `if/else` แยกคำสั่ง แล้วใช้ `mqtt.publish()` ส่งผลกลับ

## 3. ส่งคำสั่งและอ่านผลใน MQTTX

1. ดาวน์โหลดและเปิด [MQTTX Desktop](https://mqttx.app/downloads) สร้าง **New Connection** ใส่ชื่อเช่น `ESP32 class` เลือก `mqtt://` ใส่ host `broker.emqx.io` และ port `1883` เลือก MQTT **3.1.1** ใช้ Client ID เริ่มต้นและปล่อยช่อง Username/Password ว่าง แล้วกด **Connect**
2. กด **New Subscription** พิมพ์ topic ที่ลงท้าย `/led/state` ของกลุ่ม เลือก QoS 0
3. ในช่องส่งข้อความ ใส่ topic ที่ลงท้าย `/led/set` เลือกรูปแบบ **Plaintext** (บางรุ่นแสดงว่า **Plain Text**) และปิด Retain พิมพ์ `ON` แล้วกดส่ง ควรเห็น LED ติด และ MQTTX รับ `ON` บน `/led/state` ลองส่ง `OFF` ให้ไฟดับ
4. ส่ง `STATUS` แล้วดูสถานะเดิมตอบกลับโดยไฟไม่เปลี่ยน ลองพิมพ์ `on` ตัวเล็กเพื่อดูว่าโค้ดรับเฉพาะคำสั่งตามตาราง

ถ้า MQTTX ต่อได้แต่ไฟไม่เปลี่ยน ให้เทียบชื่อกลุ่มและ topic กับ Serial ทีละตัว และตรวจรูปแบบข้อความ หากเชื่อมต่อ broker ไม่ได้ทั้งสองเครื่อง ให้ตรวจว่า Wi‑Fi ออกอินเทอร์เน็ตได้และอนุญาต port 1883

**ส่งงาน** เก็บภาพ MQTTX ที่เห็นทั้งคำสั่งและสถานะที่ตอบกลับ พร้อมบอกว่าแต่ละข้อความใช้ topic ใด
