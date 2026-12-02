# แล็บ 02 · ตั้งค่า Arduino IDE บน Windows 10

[← แล็บก่อนหน้า](../01-esp32/README.md) · [สารบัญ](../../README.md) · [แล็บถัดไป →](../03-code-basics/README.md)

**เป้าหมาย** เลือกบอร์ดกับ COM ให้ถูก อัปโหลด Blink ที่มากับ Arduino IDE และอ่านข้อความจากบอร์ดได้

## 1. ติดตั้ง Arduino IDE และแพ็กเกจ ESP32

1. ไปที่ [Arduino Software](https://www.arduino.cc/en/software/) ดาวน์โหลดตัวติดตั้ง **Arduino IDE 2** สำหรับ Windows 64-bit จากนั้นเปิดตัวติดตั้งและเปิดโปรแกรม
2. เปิด **File → Preferences** แล้วเพิ่ม URL นี้ใน **Additional Boards Manager URLs** หากมี URL อยู่แล้ว ให้ใช้ปุ่มข้างช่องเพื่อเพิ่ม URL เป็นอีกบรรทัด

   ```text
   https://espressif.github.io/arduino-esp32/package_esp32_index.json
   ```

3. เปิด **Boards Manager** ทางซ้าย หรือ **Tools → Board → Boards Manager** ค้นหา `esp32` แล้วติดตั้ง **esp32 by Espressif Systems** รุ่น 3.x [คู่มือติดตั้งของ Espressif](https://docs.espressif.com/projects/arduino-esp32/en/latest/installing.html)

![หน้าต่าง Additional Boards Manager URLs ที่มี URL ของ Espressif อยู่ในบรรทัดแรก](images/boards-manager-urls.png)

## 2. เสียบบอร์ดและหา COM

1. เสียบสาย USB **ที่ส่งข้อมูลได้** หาก S3 มีสองพอร์ต ให้เริ่มที่ช่อง **UART** หรือ **USB-to-UART** และตั้ง **Tools → USB CDC On Boot → Disabled** ถ้าใช้ช่อง USB native บน S3 ให้เปิด **USB CDC On Boot → Enabled** เพื่อให้ `Serial` ออกทาง USB
2. คลิกขวาปุ่ม Start → **Device Manager → Ports (COM & LPT)** ลองถอดแล้วเสียบใหม่ แล้วจด COM ที่โผล่ เช่น `COM5` หากไม่มี COM ให้ลองสายข้อมูลอีกเส้นหรือเสียบเข้าช่อง USB ของคอมโดยตรง
3. หาก Windows ยังขึ้นอุปกรณ์ไม่รู้จัก ให้ดูชื่อชิปเล็กใกล้ USB แล้วติดตั้งไดรเวอร์ให้ตรงรุ่น

   | ชิป USB-to-Serial | ดาวน์โหลดและติดตั้ง |
   | --- | --- |
   | CP2102 / CP210x | [Silicon Labs VCP](https://www.silabs.com/software-and-tools/usb-to-uart-bridge-vcp-drivers) แตกไฟล์ Universal Windows Driver แล้วใช้ **Update driver → Browse my computer for drivers** ใน Device Manager เลือกโฟลเดอร์ที่แตก |
   | CH340 / CH341 | [WCH CH341SER](https://www.wch-ic.com/downloads/CH341SER_EXE.html) เปิดตัวติดตั้งแล้วกด **INSTALL** |
   | CH343 / CH9102 | [WCH CH343SER](https://www.wch-ic.com/downloads/CH343SER_EXE.html) เปิดตัวติดตั้งแล้วกด **INSTALL** |

4. ถอดเสียบใหม่แล้วดู COM อีกครั้ง ใน IDE ใช้ **Tools → Board** เลือก `ESP32S3 Dev Module` สำหรับ S3 หรือ `ESP32 Dev Module` สำหรับ WROOM-32 ถ้ามีชื่อบอร์ดตรงรุ่นให้เลือกชื่อนั้น แล้วเลือก **Tools → Port → COM** ที่จดไว้

## 3. รู้จักหน้าต่างที่ต้องใช้

![หน้าต่าง Arduino IDE แสดงปุ่ม Verify, Upload, ตัวเลือกบอร์ด และพื้นที่เขียนโค้ด](images/arduino-ide-editor.png)

| ส่วนใน IDE | ใช้เมื่อ |
| --- | --- |
| Editor และ File → Open / Save As | เปิดไฟล์ `.ino` ที่ทำไว้ เขียนโค้ด และบันทึกเป็น sketch ของตัวเอง |
| Board Selector หรือ Tools → Board / Port | เลือกรุ่นบอร์ดกับช่องที่ต่ออยู่ |
| Verify (✓) และ Output ด้านล่าง | ตรวจว่าแปลงโค้ดได้ และอ่านข้อความผิดพลาดถ้ามี |
| Upload (→) | ตรวจแล้วส่งโปรแกรมลงบอร์ด |
| File → Examples | เปิดตัวอย่างในตัวและตัวอย่างจากไลบรารี |
| Boards Manager / Library Manager | เพิ่มการรองรับบอร์ด / เพิ่มคำสั่งสำหรับอุปกรณ์ เช่น OLED |
| Serial Monitor / Serial Plotter | อ่านข้อความจากบอร์ด / ดูข้อมูลตัวเลขเป็นกราฟ |

## 4. อัปโหลด Blink จาก Examples

1. เปิด **File → Examples → 01.Basics → Blink** แล้วใช้ **File → Save As** ตั้งชื่อสำเนา เช่น `MyBlink`
2. ถ้าคู่มือบอร์ดยืนยันว่ามี LED ผู้ใช้แบบธรรมดาและบอร์ดใน IDE รองรับ `LED_BUILTIN` ให้ลองอัปโหลดตัวอย่างเดิม ถ้า LED เป็นไฟเลี้ยงหรือ RGB แบบ addressable หรือพบ `LED_BUILTIN was not declared` ให้ใช้ LED ภายนอกตามขั้นตอนด้านล่าง
3. กด **Verify** แล้วกด **Upload** ดูข้อความ **Done uploading** ควรเห็นไฟติดประมาณ 1 วินาทีและดับประมาณ 1 วินาที ทำซ้ำ
4. เปลี่ยน `delay(1000)` ทั้งสองแห่งเป็น `delay(250)` แล้วกด Upload อีกครั้ง สังเกตว่าไฟกระพริบเร็วขึ้น [ตัวอย่าง Blink ของ Arduino](https://docs.arduino.cc/built-in-examples/basics/Blink/)

**ถ้าต้องใช้ LED ภายนอก** ถอด USB ก่อนต่อสาย จาก GPIO5 (S3) หรือ GPIO16 (WROOM-32) ผ่านตัวต้านทาน 220–330 Ω ไปขาขั้วบวกของ LED (มักเป็นขายาว) แล้วต่อขั้วลบไป GND เพิ่ม `const int LED_PIN = 5;` ไว้เหนือ `setup()` (เปลี่ยนเป็น `16` สำหรับ WROOM-32) แล้วแทน `LED_BUILTIN` ในโค้ดทั้งสามจุดด้วย `LED_PIN` จากนั้นเสียบ USB แล้ว Upload

## 5. ทดสอบ Serial Monitor

เปิดแล้วอัปโหลด [SerialCheck.ino](code/SerialCheck/SerialCheck.ino) จากนั้นเปิด **Tools → Serial Monitor** ตั้งความเร็ว **115200 baud** จะเห็น `ESP32 ready` ทุกวินาที เก็บภาพผล Blink หรือข้อความนี้เป็นหลักฐานการทดลอง

| อาการ | ลองตรวจ |
| --- | --- |
| Upload ค้างที่ Connecting | ตรวจ Board/COM แล้วลองกด BOOT ค้างตอนขึ้น Connecting ปล่อยเมื่อเริ่มเขียน ถ้ายังไม่ได้ให้กด BOOT ค้าง กดแล้วปล่อย EN/RESET แล้วปล่อย BOOT เพื่อเข้าโหมดอัปโหลด |
| COM ถูกใช้งาน | ปิดโปรแกรมอื่นที่เปิด COM หรือ Serial Monitor จาก IDE อีกหน้าต่าง |
| Upload ผ่าน แต่ไฟไม่กระพริบ | ตรวจว่าขาที่ใช้ตรงกับบอร์ด หรือใช้ LED ภายนอกตามขั้นตอนด้านบน |
| Serial เงียบหรือตัวอักษรเพี้ยน | ตั้ง 115200 ให้ตรง แล้วกด EN/RESET สำหรับ S3 ตรวจพอร์ต USB และค่า USB CDC ตามขั้นที่ 2 |

สำหรับ S3 ที่ใช้พอร์ต USB native หากยังไม่เห็น COM ให้กด BOOT ค้าง กดแล้วปล่อย EN/RESET จากนั้นปล่อย BOOT แล้วเลือก COM ที่ปรากฏใหม่อีกครั้ง [คู่มือ USB CDC ของ Espressif](https://docs.espressif.com/projects/arduino-esp32/en/latest/tutorials/cdc_dfu_flash.html)

ภาพหน้าจอ Arduino IDE จากบทเรียน ESP32 ฉบับเดิมของผู้สอน
