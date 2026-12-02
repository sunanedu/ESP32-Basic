# แล็บ 09 · ส่งและรับ MQTT ด้วย MQTTX

[← แล็บก่อนหน้า](../08-wifi/README.md) · [สารบัญ](../../README.md) · [สร้างแอป Android ต่อ →](../10-app/README.md)

**เป้าหมาย** คลิกส่ง `ON` และ `OFF` ใน MQTTX ให้ไฟที่ ESP32 เปลี่ยน แล้วดูสถานะที่บอร์ดส่งกลับ

## ขั้นที่ 1 · ตั้งชื่อกลุ่มและแยกหัวข้อสองทาง

**MQTTX Desktop** กับ **ESP32** เป็นลูกข่าย (client) ส่วน **EMQX** ที่ `broker.emqx.io` เป็น broker สาธารณะที่รับและส่งต่อข้อความ การส่งใช้ `publish` การติดตามใช้ `subscribe` และชื่อช่องทางคือ **topic**

![MQTTX ส่ง ON ผ่าน EMQX ไปยัง ESP32 ผ่านหัวข้อ led/set แล้ว ESP32 ส่ง ON กลับผ่าน led/state](images/mqtt-message-flow.png)

1. ตั้งรหัสกลุ่ม 1–32 ตัวด้วยอักษรอังกฤษตัวเล็ก ตัวเลข หรือขีดกลาง ให้ต่างจากกลุ่มอื่น เช่น `room2-a8f3`
2. เขียน topic สองชื่อไว้ข้างตัว แล้วแทน `room2-a8f3` ด้วยรหัสกลุ่มของตัวเอง ใช้ชื่อกลุ่มเดียวกันในโค้ดและ MQTTX

| งาน | Topic ตัวอย่าง | ข้อความ |
| --- | --- | --- |
| สั่ง LED | `esp32-basic/room2-a8f3/led/set` | `ON`, `OFF`, `STATUS` |
| รอฟังสถานะ | `esp32-basic/room2-a8f3/led/state` | `ON` หรือ `OFF` |

ใช้ broker สาธารณะกับ LED แรงดันต่ำและข้อความทดลองเท่านั้น ผู้ใช้อื่นอาจเห็นข้อความหรือส่งคำสั่งในหัวข้อเดียวกันได้

## ขั้นที่ 2 · ต่อ LED และติดตั้ง PubSubClient

1. ถอด USB แล้วต่อ LED ภายนอกตาม [แผนการต่อ LED ในแล็บ 04](../04-led-relay/README.md) ใช้ **GPIO5** สำหรับ S3 หรือ **GPIO16** สำหรับ WROOM-32 ผ่านตัวต้านทานไปขั้วบวก LED และต่อขั้วลบไป GND จากนั้นเสียบ USB
2. เปิด Arduino IDE คลิกรูปหนังสือ **Library Manager** ทางซ้าย พิมพ์ **PubSubClient** ที่ช่องค้นหา
3. เลือก **PubSubClient by Nick O’Leary** คลิก **Install** แล้วรอให้ขึ้นว่าติดตั้งเสร็จ

## ขั้นที่ 3 · ใส่ค่า Wi‑Fi และหัวข้อให้ ESP32

1. เปิดโฟลเดอร์ [MqttLed](code/MqttLed) ทำสำเนา [secrets.example.h](code/MqttLed/secrets.example.h) เป็น `secrets.h` ข้างไฟล์ `.ino` ตามวิธีในแล็บ 08
2. เปิด `secrets.h` ด้วย Notepad ใส่ `WIFI_SSID` และ `WIFI_PASSWORD` ตามแล็บ 08 แล้วใส่รหัสกลุ่มใน `GROUP_ID` เช่น `"room2-a8f3"` กด **Ctrl+S**
3. กลับ Arduino IDE กด **File → Open…** เลือก [MqttLed.ino](code/MqttLed/MqttLed.ino) เลือก Board/Port แล้วกด **Upload (→)**
4. เปิด **Tools → Serial Monitor** ตั้ง **115200 baud** รอให้ขึ้น `MQTT connected` และชื่อ topic สองบรรทัด เปิดหน้าจอนี้ไว้เทียบกับ MQTTX

## ขั้นที่ 4 · เปิด MQTTX แล้วเชื่อมต่อ broker

1. เปิด **MQTTX Desktop** จาก Start หากยังไม่มี ให้ดาวน์โหลดตัวติดตั้ง Windows จาก [MQTTX](https://mqttx.app/downloads)
2. คลิก **New Connection** หรือไอคอน **+** ในหน้า Connections แล้วกรอกค่าตามตาราง

| ช่องใน MQTTX | ค่า |
| --- | --- |
| Name | `ESP32 class` หรือชื่อที่จำได้ |
| Host (ช่องโปรโตคอล) | `mqtt://` |
| Host (ช่องชื่อ server) | `broker.emqx.io` |
| Port | `1883` |
| SSL/TLS | ปิดสำหรับพอร์ต 1883 ในใบงานนี้ |
| MQTT Version | `3.1.1` ใน Advanced ถ้าพับอยู่ |
| Username / Password | เว้นว่าง |
| Client ID | ใช้ค่าที่ MQTTX สุ่มไว้ |

3. คลิก **Connect** ที่มุมบนขวา แล้วรอให้ขึ้นว่าเชื่อมต่อ

![หน้าตั้งค่า MQTTX ที่เห็นช่อง Host, Port และ MQTT Version](images/mqttx-connection.png)

ดูตำแหน่งช่องในภาพ แล้วตั้ง Host และ Port ตามตาราง และเลือก **MQTT 3.1.1**

## ขั้นที่ 5 · กด New Subscription เพื่อรอรับสถานะ

1. คลิกชื่อการเชื่อมต่อที่สร้าง จากนั้นคลิก **New Subscription**
2. ที่ช่อง **Topic** วาง topic ของกลุ่มที่ลงท้ายด้วย **`/led/state`** ตั้ง **QoS 0** แล้วคลิก **Confirm**
3. ดูว่าชื่อ topic โผล่ในรายการ Subscription ก่อนเริ่มส่งคำสั่ง

![หน้าต่าง New Subscription ของ MQTTX แสดงช่อง Topic, QoS และปุ่ม Confirm](images/mqttx-subscribe.png)

ในช่อง **Topic** ใช้หัวข้อของกลุ่มที่ลงท้ายด้วย **/led/state**

## ขั้นที่ 6 · ส่ง ON แล้วเปรียบเทียบข้อความที่กลับมา

1. ไปที่ช่องส่งข้อความด้านล่าง วาง topic ของกลุ่มที่ลงท้ายด้วย **`/led/set`** เลือก **Plaintext** หรือ **Plain Text** และปิด **Retain**
   ![ช่องส่งข้อความและไอคอน Send มุมขวาล่างใน MQTTX](images/mqttx-publish.png)

   เปลี่ยนตัวเลือกรูปแบบข้อความด้านบนซ้ายเป็น **Plaintext** แล้วใช้ **/led/set** ของกลุ่ม

2. คลิกช่องข้อความ พิมพ์ `ON` แล้วกดไอคอน **Send** ไฟควรติด และในพื้นที่ข้อความจะมี `ON` ที่รับกลับบน topic `/led/state`
3. พิมพ์ `OFF` แล้วกด **Send** ไฟควรดับ ลองส่ง `STATUS` เพื่อขออ่านสถานะเดิม
4. ถ้าส่งได้แต่ไฟไม่เปลี่ยน ให้เทียบ **รหัสกลุ่ม**, **/led/set** และตัวพิมพ์ใหญ่ของข้อความกับ Serial Monitor หาก broker ต่อไม่ได้ ให้ตรวจอินเทอร์เน็ตและพอร์ต 1883

เมื่อทดสอบสำเร็จ พื้นที่ข้อความจะมีทั้งรายการส่งและรายการรับ ตัวอย่างเมื่อเปิดไฟ

| ดูใน MQTTX | Topic | ข้อความ |
| --- | --- | --- |
| Published | `esp32-basic/room2-a8f3/led/set` | `ON` |
| Received | `esp32-basic/room2-a8f3/led/state` | `ON` |

ในโค้ด `mqtt.subscribe()` เปิดรับคำสั่ง `mqtt.loop()` เรียก `handleMessage()` เมื่อมีข้อความ และ `mqtt.publish()` ส่งสถานะที่ได้กลับ

**ส่งงาน** แนบภาพ MQTTX ที่เห็นคำสั่งกับสถานะตอบกลับ แล้วจดว่าข้อความแต่ละทางใช้ topic ใด

[แบบฝึกเสริม · สั่ง LED จากเว็บ](../10-app/BROWSER-EXERCISE.md)

[ที่มาภาพหน้าจอ](../IMAGE-SOURCES.md) · [บริการ MQTT สาธารณะของ EMQX](https://www.emqx.com/en/mqtt/public-mqtt5-broker) · [คู่มือ MQTTX Desktop](https://mqttx.app/docs/get-started)
