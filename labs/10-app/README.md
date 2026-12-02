# แล็บ 10 · สร้างแอป Android ESP32 Smart Home

[← แล็บก่อนหน้า](../09-mqtt/README.md) · [สารบัญ](../../README.md) · [แล็บถัดไป →](../11-secure-app/README.md)

**เป้าหมาย** สร้างแอป React Native ของกลุ่มจากซอร์ส Smart Home ต้นทาง เปิดบน Android ได้ เพิ่มบอร์ด ดูอุณหภูมิ/ความชื้น สั่งรีเลย์ 2 ช่อง และดูประวัติที่เก็บในโทรศัพท์

ในแล็บ 09 เราใช้ MQTTX ส่งคำสั่งเอง แล็บนี้ให้แอปทำหน้าที่นั้น โดยอ่าน **สถานะที่บอร์ดส่งกลับ** ก่อนแสดงว่าเปิดหรือปิด

## ขั้นที่ 1 · ทำสำเนาโปรเจกต์ของกลุ่ม

1. ทำ [ขั้นเตรียม Windows และ Android](../ANDROID-SETUP.md) ให้ `node -v`, `java -version` และ `adb devices -l` ทำงาน
2. ใน File Explorer ไปที่แล็บ 10 แล้วคัดลอกทั้งโฟลเดอร์ [mobile](mobile) ไปไว้ในโฟลเดอร์สั้น ๆ ของกลุ่ม เช่น `D:\AI\MySmartHome` ถ้าคัดลอกจากสำเนาที่เคย build ให้ข้าม `node_modules`, `android`, `ios` และ `dist` ระดับบน โฟลเดอร์ที่เปิดต้องเห็น `package.json`, `app.json`, `App.tsx` และ `src` อยู่ระดับเดียวกัน
3. เปิดโฟลเดอร์นั้นในโปรแกรมแก้โค้ด คลิก `app.json` แล้วแก้ `expo.name` เป็นชื่อแอปของกลุ่มและ `expo.android.package` เป็นรหัสเฉพาะ เช่น `com.example.smarthomea7f2` กด **Ctrl+S** รหัสนี้ใช้แยกแอปในโทรศัพท์

## ขั้นที่ 2 · เปิดแอปครั้งแรกบน Android

1. เปิด PowerShell ในโฟลเดอร์โปรเจกต์ ต่อโทรศัพท์หรือเปิด Emulator แล้วรันทีละบรรทัด

   ```powershell
   npm.cmd ci
   npm.cmd run typecheck
   npm.cmd run android
   ```

2. รอ Gradle สร้างแอปและติดตั้ง หากมีทั้งมือถือและ Emulator ให้เลือกเครื่องที่จะทดสอบด้วย `npm.cmd run android -- --device` รอหน้า **Smart Home** ขึ้นพร้อมปุ่ม **เพิ่มอุปกรณ์**
3. ใน `src/screens/Dashboard.tsx` หา `title="Smart Home"` เปลี่ยนเป็นชื่อกลุ่ม กด **Ctrl+S** แล้วดูว่าหัวหน้าจอเปลี่ยน ถ้าไม่รีเฟรชเอง ให้เปิดเมนูนักพัฒนาแล้วกด **Reload** หรือกด `r` ในหน้าต่าง Metro

**จุดตรวจ** หน้าแรกเปิดได้แม้ยังไม่ได้เพิ่มบอร์ด ใครที่ต้องการฝึกสร้าง UI ข้อมูล และ MQTT ทีละชิ้น ใช้ [ใบงานลงมือเขียนทีละส่วน](BUILD-OWN.md) ต่อจากขั้นนี้

## ขั้นที่ 3 · ต่อกับอุปกรณ์จำลองก่อนต่อวงจร

1. เปิด PowerShell อีกหน้าต่างในโฟลเดอร์โปรเจกต์ รันคำสั่งด้านล่างโดยเปลี่ยน `a7f2` เป็นรหัสเฉพาะกลุ่ม

   ```powershell
   node scripts/simulate-device.mjs lab-sim-a7f2
   ```

2. รอบรรทัด `"event":"ready"` แล้วจด ID จากบรรทัดนั้น เปิดแอป กด **เพิ่มอุปกรณ์** ตั้งชื่อ **ชุดจำลองกลุ่มเรา** ใส่ **STUDENT_ID** ตรงตัวจำลอง แล้วกด **บันทึกอุปกรณ์**
3. เปิดรูปเฟือง **ตั้งค่า** ตรวจ Host `broker.emqx.io` พอร์ต `8084` และ path `/mqtt` กด **บันทึกและเชื่อมต่อ** แล้วกลับหน้าแรก รอให้เห็น **Broker เชื่อมแล้ว** กับ **ESP32 ออนไลน์**

<img src="images/add.png" alt="หน้าฟอร์มเพิ่มอุปกรณ์ที่มีชื่อ ห้อง และ STUDENT_ID" width="260"> <img src="images/settings.png" alt="หน้าตั้งค่า MQTT ของแอป Android" width="260">

สองภาพมาจากแอปต้นทาง ชื่อและรหัสในภาพเป็นตัวอย่าง

## ขั้นที่ 4 · สั่งงาน แล้วลองเมื่อไม่มีข้อมูล

1. กดปุ่มช่อง 1 จาก Dashboard สังเกต **กำลังรอรายงาน…** แล้วรอให้ขึ้น **เปิด** ดูหน้าต่างตัวจำลองว่ามี `"event":"command"`
2. กดปิดช่อง 1 จากนั้นลองช่อง 2 และ **ปิดทั้งหมด** เช็กผลของแต่ละช่องก่อนกดครั้งต่อไป
3. ใน PowerShell ของตัวจำลองพิมพ์ `invalid` แล้วกด Enter แอปควรให้เห็นว่าอ่านค่าเซนเซอร์ไม่ได้ พิมพ์ `valid` เพื่อกลับมาส่งตัวเลข
4. พิมพ์ `silent` รออย่างน้อย 15 วินาที ปุ่มควรหยุดให้สั่งงานเมื่อไม่มีข้อมูลสด พิมพ์ `resume` เพื่อกลับมาทดสอบ
5. กด **ดูประวัติ** แล้วปิดและเปิดแอปอีกครั้ง ชุดอุปกรณ์และประวัติควรยังอยู่ใน SQLite ของเครื่อง

<img src="images/dashboard.png" alt="Dashboard ของแอปต้นทางที่แสดง Broker, ESP32, ค่าเซนเซอร์ และรีเลย์" width="285"> <img src="images/edit.png" alt="หน้าแก้ไขชื่ออุปกรณ์และชื่อรีเลย์" width="285">

## ขั้นที่ 5 · เปลี่ยนจากเครื่องจำลองเป็น ESP32

ใช้บอร์ดเปล่าก่อนได้ ระหว่างใช้ broker สาธารณะให้ใช้ชุดทดลองแรงดันต่ำและหัวข้อของกลุ่มเท่านั้น ถ้าใช้รีเลย์ให้เว้น COM/NO/NC ว่างตาม [แล็บ 04](../04-led-relay/README.md)

1. เปิดโฟลเดอร์ [เฟิร์มแวร์ Smart Home](code/lab07_smart_home) ทำสำเนา [secrets.example.h](code/lab07_smart_home/secrets.example.h) เป็น `secrets.h` ไว้ข้าง `.ino` ใส่ `WIFI_SSID`, `WIFI_PASS` และ `STUDENT_ID` ของบอร์ด เช่น `desk-a7f2` ให้ต่างจาก ID ตัวจำลอง
2. ใน Arduino IDE เปิด **Library Manager** ติดตั้ง **PubSubClient, ArduinoJson, DHT sensor library, Adafruit Unified Sensor, Adafruit GFX Library** และไดรเวอร์ OLED ที่เลือก เปิด [config.h](code/lab07_smart_home/config.h) ตั้ง `SMART_HOME_USE_SH1106` เป็น `1` สำหรับ SH1106 หรือคง `0` สำหรับ SSD1306
3. ถ้าต่อโมดูล ให้ถอด USB และแหล่งจ่ายก่อนต่อสายตามตาราง ใช้ภาพจาก [แล็บรีเลย์](../04-led-relay/README.md) กับ [แล็บ OLED](../05-oled/README.md) ช่วยไล่สาย

| สายสัญญาณ | ESP32-S3 | ESP32-WROOM-32 |
| --- | --- | --- |
| Relay IN1 / IN2 | GPIO16 / GPIO17 | GPIO26 / GPIO27 |
| OLED SDA / SCL | GPIO8 / GPIO9 | GPIO21 / GPIO22 |
| DHT11 DATA | GPIO4 | GPIO4 |

OLED ใช้ 3V3/GND ใช้โมดูล DHT11 ที่รองรับ 3.3 V และมีตัวต้านทาน pull-up ในตัว ต่อ VCC/GND/DATA ตามสกรีน ฝั่งรีเลย์ใช้ไฟตามพิกัดโมดูลและ GND ร่วมกับ ESP32

4. เปิด [lab07_smart_home.ino](code/lab07_smart_home/lab07_smart_home.ino) จากทั้งโฟลเดอร์ เลือก **Tools → Board / Port** แล้วคลิก **Upload** เปิด **Tools → Serial Monitor** ที่ **115200 baud** และรอสถานะเชื่อมต่อ MQTT
5. กลับแอป เพิ่มอุปกรณ์อีกตัวด้วย ID จาก `secrets.h` รอข้อมูลสดแล้วกด ON/OFF ทีละช่อง ค่าบอร์ดเปล่าจะขึ้นว่าอ่านเซนเซอร์ไม่ได้ และ state ที่บอร์ดรายงานเป็นระดับที่สั่ง GPIO เท่านั้น

## ขั้นที่ 6 · เทียบผลแอปกับ MQTTX แล้วสร้าง APK

1. ใน MQTTX Desktop ใช้การเชื่อมต่อ TCP พอร์ต `1883` จากแล็บ 09 กด **New Subscription** แล้วติดตาม `home/desk-a7f2/relay/1/set`, `home/desk-a7f2/relay/1/state` และ `home/desk-a7f2/sensor` เปลี่ยน ID ให้ตรงกลุ่ม ส่วนแอปใช้ WSS พอร์ต 8084 และคุยกับ broker เดียวกัน
2. กดสั่งจากแอป แล้วเปรียบเทียบ `/relay/1/set` ที่ส่งกับ `/relay/1/state` ที่ได้จากบอร์ด ใช้ **QoS 0**, **Retain ปิด** เมื่อส่งคำสั่ง เปิด Serial ดูเทียบถ้าผลต่างกัน
3. กลับ PowerShell ในโปรเจกต์แล้วรัน

   ```powershell
   npm.cmd test
   npm.cmd run build:apk -- -BuildRoot D:\e32-build -Architectures arm64-v8a
   ```

   ถ้า `npm.cmd test` หยุดที่ `ERR_DLOPEN_FAILED` ซึ่งระบุ Application Control ให้จดว่าเครื่องนั้นเปิดตัวรัน Vitest ไม่ได้ แล้วทำ typecheck, lint และทดสอบกับตัวจำลองต่อ

4. เมื่อสคริปต์จบ ไฟล์อยู่ที่ `dist\apk\esp32-smart-home-release.apk` ถ้าต้องติดตั้งบนโทรศัพท์ของกลุ่ม ให้เช็กว่า `adb devices -l` เห็นเครื่องแล้วรัน `adb install -r .\dist\apk\esp32-smart-home-release.apk` ใช้ `adb -s` ระบุเครื่องเมื่อมีหลายเครื่อง APK ชุดเรียนลงนามด้วย debug key

**ส่งงาน** ส่งซอร์สของกลุ่ม, APK ถ้าสร้างได้, ภาพ Dashboard และภาพรายงาน `/state` แยกให้ชัดว่าผลมาจากบอร์ดจริงหรือตัวจำลอง เก็บ `secrets.h` ไว้เฉพาะเครื่อง

[ที่มาซอร์สและภาพ](../APP-SOURCES.md) · [แบบฝึกเว็บจากแล็บ 09](BROWSER-EXERCISE.md)
