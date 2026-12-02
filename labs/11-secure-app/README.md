# แล็บ 11 · สร้างแอป Android S3 HomeGuard

[← แล็บก่อนหน้า](../10-app/README.md) · [สารบัญ](../../README.md)

**เป้าหมาย** สร้างแอป HomeGuard ของกลุ่ม ติดตั้งบน Android จับคู่ ESP32-S3 ผ่าน BLE และสั่งงานได้หลังยืนยันตัวตน

เริ่มจาก **ESP32-S3 บอร์ดเปล่า Flash 16 MB**, สาย USB data, โทรศัพท์ **Android 11 ขึ้นไป** ที่ตั้งล็อกหน้าจอไว้ และ Wi‑Fi 2.4 GHz ชุดนี้ให้ตรวจ GPIO บนบอร์ดเปล่าก่อน โดยยังเว้นขั้วหน้าสัมผัสรีเลย์ไว้ตลอดใบงาน

| ชั้นที่เพิ่มจาก Smart Home | ทำอะไร |
| --- | --- |
| BLE Security2 | ส่งการตั้งค่าผ่านช่องทางเข้ารหัส หลังผู้เรียนกดปุ่มเปิดช่วงจับคู่ใกล้บอร์ด |
| TLS | ตรวจตัวตนของ broker และเข้ารหัสการรับส่งไปยัง broker |
| Keystore และ Session | เก็บข้อมูลคีย์ด้วย Android Keystore และเปิดสิทธิ์ควบคุมเมื่อยืนยันตัวตนแล้ว |
| คำสั่งเข้ารหัสและสถานะตอบกลับ | แอปส่งคำสั่งที่เข้ารหัสระดับแอป และรอผลจากเฟิร์มแวร์ก่อนเปลี่ยนสถานะ |

## ขั้นที่ 1 · ทำสำเนา HomeGuard ให้เป็นแอปของกลุ่ม

1. ใช้เครื่องมือ Android จาก [แล็บ 10](../ANDROID-SETUP.md) เปิด File Explorer แล้วคัดลอก [mobile ของ HomeGuard](mobile) ไปโฟลเดอร์ใหม่ เช่น `D:\AI\MyHomeGuard` ถ้าคัดลอกจากสำเนาที่เคย build ให้ข้าม `node_modules`, `android`, `ios` และ `dist` เฉพาะระดับบน
2. เปิด `app.json` เปลี่ยน `expo.name` เป็นชื่อแอปของกลุ่ม แล้วตั้ง `expo.android.package` ให้ต่างจาก Smart Home เช่น `com.example.homeguarda7f2` กด **Ctrl+S**
3. ดูว่าโฟลเดอร์ `plugins` และ `modules/homeguard-security/android` อยู่ครบ ตัวแรกกำหนดตอน Expo สร้างโปรเจกต์ Android ส่วนตัวหลังเป็นซอร์ส Kotlin, BLE และกติกา build ของโมดูล
4. ถ้าต้องการลงมือเพิ่มหน้าจอและผูกกติกาความปลอดภัยทีละชิ้น ใช้ [ใบงานทำแอปของกลุ่มทีละช่วง](BUILD-OWN.md) แล้วกลับมาสร้าง APK ตามขั้นถัดไป

## ขั้นที่ 2 · สร้าง APK แล้วติดตั้งบน Android

1. เปิด **PowerShell 7** ในโฟลเดอร์ที่เห็น `package.json` รันทีละคำสั่งแล้วรอให้จบ

   ```powershell
   npm.cmd ci
   npm.cmd run typecheck
   npm.cmd test
   pwsh -File .\scripts\build-homeguard.ps1 -BuildRoot D:\hg-build\group-a7f2 -Architectures arm64-v8a
   ```

2. สคริปต์ตรวจ Kotlin บนเครื่อง แล้วสร้าง Release APK ใน `dist\apk\s3-homeguard-2.1.3.apk` เปลี่ยนชื่อไฟล์ในคำสั่งตามเวอร์ชันจริงถ้าแก้ `expo.version` ในโปรเจกต์
3. เสียบ Android เปิด USB debugging แล้วรัน `adb devices -l` ให้ขึ้น `device` จากนั้นรัน `adb install -r .\dist\apk\s3-homeguard-2.1.3.apk` ถ้ามีหลายเครื่องให้ระบุ serial ด้วย `adb -s`
4. เปิดแอปที่มีชื่อของกลุ่ม ควรเห็นเมนู **หน้าหลัก · อุปกรณ์ · + · ประวัติ · ตั้งค่า** แอปใช้โมดูล Kotlin จึงต้องทดสอบจาก APK หรือ dev build บน Android

## ขั้นที่ 3 · ตรวจ crypto และการเชื่อมต่อจากโทรศัพท์

1. ตั้งรหัสล็อกหน้าจอของ Android แล้วเปิด Bluetooth
2. ในแอปแตะ **ตั้งค่า → ความปลอดภัย → ทดสอบ crypto ในโทรศัพท์** ควรเห็น `PASS • HKDF / AES-GCM / SRP packet` จดผลนี้แยกจากผล build
3. แตะ **ตั้งค่า → MQTT Broker → ทดสอบการเชื่อมต่อ TLS** ของโปรไฟล์ห้องเรียน `broker.emqx.io:8883` ควรเห็น **TLS + MQTT ผ่าน** ผลนี้ตรวจการเชื่อมต่อจากโทรศัพท์ การ์ดรีเลย์ยังรอจับคู่และยืนยัน Session

<img src="images/security.png" alt="เมนูความปลอดภัยและการทดสอบ crypto บน Android ของแอปต้นทาง" width="255"> <img src="images/brokers.png" alt="หน้ารายการ MQTT Broker และปุ่มทดสอบ TLS" width="255">

โปรไฟล์เริ่มต้นเป็น broker สาธารณะสำหรับฝึก แม้ข้อความสั่งงาน HomeGuard จะเข้ารหัส Broker ยังเห็น metadata ของการเชื่อมต่อ หากมี broker ห้องเรียนแบบส่วนตัว ให้ใช้ TLS และสิทธิ์ตาม topic ของแต่ละบัญชี [เอกสาร EMQX](https://docs.emqx.com/en/cloud/latest/connect_to_deployments/esp32.html)

## ขั้นที่ 4 · อัปโหลดเฟิร์มแวร์ไปที่ ESP32-S3

1. ใน Arduino IDE เปิด **Boards Manager** เลือก `esp32 by Espressif Systems` รุ่น **3.3.13** ตามที่เฟิร์มแวร์ตรวจไว้ แล้วติดตั้ง **Adafruit SH110X**, **Adafruit GFX Library**, **DHT sensor library** และ **Adafruit Unified Sensor** ใน Library Manager [รุ่นเฟิร์มแวร์อ้างอิง](https://github.com/espressif/arduino-esp32/releases/tag/3.3.13)
2. เปิด [lab09_s3_homeguard.ino](code/lab09_s3_homeguard/lab09_s3_homeguard.ino) จากทั้ง [โฟลเดอร์เฟิร์มแวร์](code/lab09_s3_homeguard) เพื่อให้ `HgStore.h`, `HgWire.h` และ `partitions.csv` อยู่ข้างไฟล์ สำหรับบอร์ดเปล่าคง `HG_BARE_BOARD = true` และใช้ค่าตั้งต้นที่ยังไม่มี Wi‑Fi รหัสจะกรอกจากแอปช่วงจับคู่
3. ที่ **Tools** เลือก **ESP32S3 Dev Module**, COM ของบอร์ด, **Flash Size 16MB**, **Partition Scheme → 16M Flash (3MB APP/9.9MB FATFS)** และตั้ง PSRAM ให้ตรงกับบอร์ดจริง สำหรับช่อง USB-to-UART ใช้ **USB CDC On Boot → Disabled**
4. คลิก **Verify → Upload** แล้วเปิด **Serial Monitor** ตั้ง **115200 baud** และ **New Line** ควรเห็น `[READY]` พิมพ์ `status` แล้วกดส่งเพื่อจดค่า `paired` และ GPIO เริ่มต้น สำหรับบอร์ดฝึกที่ยังไม่เคยจับคู่ควรเห็น `paired=0`

## ขั้นที่ 5 · จับคู่ BLE จากโทรศัพท์

1. ในแอปแตะ **+** เลือก **BLE** กรอกชื่อบอร์ด, Wi‑Fi 2.4 GHz และเลือก broker ก่อนเปิดช่วงจับคู่
2. ใน Serial Monitor พิมพ์ `transport ble` กดส่ง แล้วกด **BOOT** บน ESP32-S3 บอร์ดเปล่าค้าง **2 วินาที** และปล่อย ระยะจับคู่มี **120 วินาที** สังเกตบรรทัด `[LOCAL_PAIR]`
3. ในแอปแตะ **ค้นหาอุปกรณ์ใกล้ตัว** เลือก `HG_…` ของกลุ่ม ตรวจ **Service UUID** จากผลค้นหาหรือ Serial ใส่ค่า `device_id` ใน **Device UUID จากบอร์ด** แล้วกรอก **Security2 username/password** จาก Serial ของรอบนั้น
4. เลื่อนลงท้ายฟอร์ม แตะ **จับคู่** แล้วทำขั้นยืนยันบนหน้าจอ Android ด้วยตัวเอง รอข้อความ **จับคู่สำเร็จ** กลับ Serial Monitor ส่ง `status` ควรเห็น `paired=1`

```text
กด BOOT ค้าง 2 วินาที → เปิด BLE 120 วินาที → เลือก HG_… ของกลุ่ม
→ กรอก Security2 และแตะจับคู่ → รอ paired=1 → กลับหน้าแอปเพื่อยืนยัน Session
```

หากครบเวลา ให้เริ่มรอบใหม่ที่บอร์ดและใช้ค่ารอบใหม่ ภาพส่งงานให้ถ่ายหลังปิดหน้ากรอกรหัส

## ขั้นที่ 6 · เปิด Session แล้วทดสอบ ON/OFF

1. กลับ **หน้าหลัก** แตะการ์ดที่ขึ้น **แตะเพื่อยืนยัน** แล้วปลดล็อกตามที่ Android ขอ รอ **ยืนยันแล้ว** และสถานะของช่องนั้น การแตะครั้งแรกเปิดสิทธิ์ของรอบนี้
2. แตะการ์ดอีกครั้งเพื่อสั่ง ON รอให้ **รอผลจากบอร์ด** เปลี่ยนเป็นสถานะที่บอร์ดตอบกลับ แล้วสั่ง OFF ทำทีละช่อง
3. ส่ง `status` ใน Serial Monitor ควรเห็น `authenticated=1` ระหว่าง Session สำหรับค่าตั้งต้น active LOW ค่า `gpio16=0` คือ CH1 ON และ `gpio16=1` คือ OFF ส่วน CH2 ใช้ `gpio17` ผลในใบงานบอร์ดเปล่าคือระดับ GPIO
4. กด Home ของ Android แล้วกลับเข้าแอป การ์ดควรล็อกและให้ยืนยันใหม่ ถ้าขึ้นว่าไม่ทราบผลคำสั่ง ให้ดู State ที่แอปขอใหม่หรือดู Serial ก่อนลองครั้งต่อไป

<img src="images/dashboard.png" alt="หน้าหลัก HomeGuard และการ์ดควบคุมสองช่อง" width="280">

## ขั้นที่ 7 · บันทึกผลก่อนต่อยอด

| ตรวจอะไร | หลักฐานของกลุ่ม |
| --- | --- |
| Build และติดตั้ง | รุ่น APK, รุ่น Android, หน้าแรกที่เปิดได้ |
| Crypto / TLS | ผลทดสอบจากหน้าความปลอดภัยและหน้า Broker |
| BLE และ Session | ข้อความจับคู่สำเร็จ, `paired=1`, `authenticated=1` |
| สั่งงาน | ค่า GPIO สองช่องก่อนและหลัง ON/OFF |
| กลับเข้าแอป | การ์ดกลับมาล็อกและขอให้ยืนยันใหม่ |

**ส่งงาน** ซอร์สของกลุ่ม, APK ถ้าสร้างได้ และตารางผล ระบุชัดว่าทดสอบถึงขั้นใด ชุดต้นทางมีรายงาน BLE/Session/GPIO บนบอร์ดเปล่าในรุ่น 2.0.5 ส่วนภาพ UI รุ่น 2.1.3 เป็นอีกรอบ การต่อยอด SoftAP, ย้าย broker, ACL และโมดูลจริงให้บันทึกผลแยก

[ที่มาซอร์สและภาพ](../APP-SOURCES.md)
