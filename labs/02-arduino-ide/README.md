# แล็บ 02 · ตั้งค่า Arduino IDE บน Windows 10

[← แล็บก่อนหน้า](../01-esp32/README.md) · [สารบัญ](../../README.md) · [แล็บถัดไป →](../03-code-basics/README.md)

**เป้าหมาย** ให้ Windows เห็น COM เลือกบอร์ดใน IDE อัปโหลด Blink ที่มากับโปรแกรม และอ่านข้อความผ่าน Serial Monitor

## ขั้นที่ 1 · ดาวน์โหลดและเปิด Arduino IDE

1. เปิด [Arduino Software](https://www.arduino.cc/en/software/) เลือก **Arduino IDE 2 → Windows 64-bit** แล้วดาวน์โหลดไฟล์ติดตั้ง `.exe`
2. เปิดโฟลเดอร์ **Downloads** ดับเบิลคลิกไฟล์ติดตั้ง แล้วทำตามหน้าต่างติดตั้งจนกด **Finish**
3. เปิด **Start** พิมพ์ **Arduino IDE** แล้วเปิดโปรแกรม หน้าหลักมี Editor ตรงกลาง ปุ่ม **Verify (✓)** กับ **Upload (→)** มุมบนซ้าย และปุ่ม **Select Board** ถัดมา

![Arduino IDE บน Windows พร้อมปุ่ม Verify, Upload และ Select Board](images/arduino-ide-editor.png)

## ขั้นที่ 2 · เพิ่ม URL ของ Espressif

1. คลิก **File → Preferences** แล้วหาหัวข้อ **Additional Boards Manager URLs**
2. คลิกปุ่มข้างช่องเพื่อเปิดหน้าต่างใส่ URL วางบรรทัดด้านล่างในแถวใหม่ ถ้ามี URL เดิมให้เก็บไว้

   ```text
   https://espressif.github.io/arduino-esp32/package_esp32_index.json
   ```

3. คลิก **OK** ในหน้าต่าง URL แล้วคลิก **OK** ใน Preferences อีกครั้ง ในภาพ URL ของ Espressif อยู่บรรทัดแรก

![หน้าต่าง Additional Boards Manager URLs ที่มี URL ของ Espressif](images/boards-manager-urls.png)

## ขั้นที่ 3 · ติดตั้งแพ็กเกจบอร์ด ESP32

1. คลิก **Boards Manager** รูปบอร์ดทางซ้าย หรือไปที่ **Tools → Board → Boards Manager…**
2. คลิกช่องค้นหาแล้วพิมพ์ `esp32` เลื่อนหารายการชื่อ **esp32 by Espressif Systems**
3. เลือกรุ่น **3.x** แล้วกด **Install** รอให้ดาวน์โหลดและติดตั้งจนรายการขึ้นสถานะติดตั้งแล้ว [คู่มือติดตั้งของ Espressif](https://docs.espressif.com/projects/arduino-esp32/en/latest/installing.html)

![Boards Manager แสดงรายการ esp32 by Espressif Systems และปุ่มติดตั้ง](images/esp32-boards-manager.webp)

## ขั้นที่ 4 · เสียบสาย USB แล้วหาเลข COM

1. ใช้สาย USB **ที่ส่งข้อมูลได้** เสียบเข้าคอม ถ้า S3 มีช่อง **UART** กับ **USB** ให้เริ่มด้วยช่อง **UART** หรือ **USB-to-UART**
2. คลิกขวาที่ **Start → Device Manager** แล้วคลิกลูกศรหน้า **Ports (COM & LPT)**
3. ถอดและเสียบ USB อีกครั้ง จดรายการที่หายแล้วกลับมา ตัวอย่างในภาพคือ `COM3` เครื่องของผู้เรียนอาจได้หมายเลขอื่น

   ![Device Manager เปิด Ports (COM & LPT) และเห็นพอร์ต CP210x ของ ESP32 ที่ COM3](images/device-manager-com.png)

4. ถ้าไม่มี COM ให้ลองสายข้อมูลอีกเส้นหรือช่อง USB ของคอมก่อน จากนั้นดูชื่อชิปสี่เหลี่ยมใกล้พอร์ต USB บนบอร์ดและเลือกไดรเวอร์ตามตาราง

| ชิป USB-to-Serial | กดติดตั้งอย่างไร |
| --- | --- |
| CP2102 / CP210x | ดาวน์โหลด **CP210x Universal Windows Driver** แล้วแตก ZIP ที่ **Device Manager** คลิกขวาที่อุปกรณ์ → **Update driver → Browse my computer for drivers → Browse…** เลือกโฟลเดอร์ที่แตก แล้วคลิก **Next** [Silicon Labs](https://www.silabs.com/software-and-tools/usb-to-uart-bridge-vcp-drivers) |
| CH340 / CH341 | ดาวน์โหลด `CH341SER.EXE` เปิดไฟล์ แล้วคลิก **INSTALL** [WCH CH341SER](https://www.wch-ic.com/downloads/CH341SER_EXE.html) |
| CH343 / CH9102 | ดาวน์โหลด `CH343SER.EXE` เปิดไฟล์ แล้วคลิก **INSTALL** [WCH CH343SER](https://www.wch-ic.com/downloads/CH343SER_EXE.html) |

ติดตั้งเสร็จแล้วถอดและเสียบ USB ใหม่ กลับไปดู Device Manager เพื่อจด COM หาก S3 ใช้พอร์ต USB native ให้ทำตามคู่มือกรณีต้องกด **BOOT** ค้าง กดแล้วปล่อย **EN/RESET** จากนั้นปล่อย **BOOT** แล้วดู COM ที่ปรากฏ [คู่มือ USB CDC ของ Espressif](https://docs.espressif.com/projects/arduino-esp32/en/latest/tutorials/cdc_dfu_flash.html)

## ขั้นที่ 5 · เลือก Board และ Port ใน Arduino IDE

1. กลับ Arduino IDE คลิก **Tools → Board → esp32** แล้วเลือกรุ่นตรงกับบอร์ด ถ้าใช้บอร์ดทั่วไป ให้เลือก **ESP32S3 Dev Module** สำหรับ S3 หรือ **ESP32 Dev Module** สำหรับ ESP32-WROOM-32
2. คลิก **Tools → Port** แล้วคลิก **COM** ที่จดจาก Device Manager หรือคลิก **Select Board → Select other board and port…** แล้วเลือก Board กับ Port ในหน้าต่างเดียวกัน
   ![ตัวเลือก Select other board and port อยู่ด้านล่างเมนู Select Board](images/ide-select-board.png)

   ภาพจากคู่มือ Arduino ใช้ดูตำแหน่งเมนู บน Windows ให้เลือกชื่อ ESP32 และพอร์ต COM ของตัวเอง

3. ถ้าใช้ S3 พอร์ต UART ให้เปิด **Tools → USB CDC On Boot** เลือก **Disabled** ถ้าใช้พอร์ต USB native ให้เลือก **Enabled** เพื่อให้ `Serial` ออกพอร์ตนั้น
4. มองชื่อบอร์ดกับพอร์ตด้านล่างของ IDE ให้ตรงก่อนกด Upload

## ขั้นที่ 6 · เปิด Blink จาก Examples แล้วอัปโหลด

1. คลิก **File → Examples → 01.Basics → Blink** เมื่อเปิดแล้วให้ใช้ **File → Save As…** ตั้งชื่อสำเนา เช่น `MyBlink` เพื่อเก็บไฟล์ที่จะแก้

   ![เมนู File ของ Arduino IDE ตรงทางเข้า Examples](images/ide-examples.png)

2. เช็กว่าบอร์ดมี LED ผู้ใช้แบบธรรมดาที่รองรับ `LED_BUILTIN` ถ้ามีให้ทดลองตัวอย่างเดิมได้เลย ถ้าไม่มี เป็นไฟเลี้ยง/RGB หรือ Verify ขึ้น `LED_BUILTIN was not declared` ให้ทำขั้นย่อยด้านล่าง
3. กด **Verify (✓)** รอให้อ่านผลจาก **Output** ด้านล่าง จากนั้นคลิก **Upload (→)** เมื่อขึ้น **Done uploading** ให้ดู LED ว่าติดหนึ่งวินาทีและดับหนึ่งวินาทีสลับกัน
4. หา `delay(1000)` สองแห่ง แก้ค่าเป็น `delay(250)` แล้วคลิก **Upload** อีกครั้ง ควรเห็นไฟกระพริบเร็วขึ้น [ตัวอย่าง Blink ของ Arduino](https://docs.arduino.cc/built-in-examples/basics/Blink/)

**เมื่อใช้ LED ภายนอก** ถอด USB แล้วต่อวงจรตาม [ภาพต่อ LED บนเบรดบอร์ด](../04-led-relay/README.md) ใช้ GPIO5 (S3) หรือ GPIO16 (WROOM-32) ผ่านตัวต้านทาน 220–330 Ω ไปขั้วบวก LED แล้วต่อขั้วลบไป GND เพิ่ม `const int LED_PIN = 5;` เหนือ `setup()` (ใช้ `16` สำหรับ WROOM-32) แทน `LED_BUILTIN` ทั้งสามจุดด้วย `LED_PIN` แล้วเสียบ USB เพื่อ Upload

## ขั้นที่ 7 · เปิด Serial Monitor แล้วตรวจข้อความจากบอร์ด

1. คลิก **File → Open…** แล้วเปิด [SerialCheck.ino](code/SerialCheck/SerialCheck.ino) ตรวจ Board/Port แล้วคลิก **Upload**
2. คลิก **Tools → Serial Monitor** หรือรูปแว่นขยายด้านบนขวา แถบ Serial Monitor จะเปิดด้านล่าง
3. คลิกช่อง baud ด้านขวาของแถบแล้วเลือก **115200 baud** ควรเห็น `ESP32 ready` ทุกวินาที ถ้าเงียบลองกด EN/RESET บนบอร์ดหนึ่งครั้ง

![แถบ Serial Monitor ด้านล่างของ Arduino IDE และปุ่มเปิดด้านบนขวา](images/ide-serial-monitor.png)

| อาการ | ลองตรงไหน |
| --- | --- |
| ค้างที่ Connecting | ตรวจ Board/COM แล้วกด BOOT ค้างตอนขึ้น Connecting ปล่อยเมื่อเริ่มเขียน |
| COM ถูกใช้งาน | ปิด Serial Monitor หน้าต่างอื่นหรือโปรแกรมที่จับ COM อยู่ |
| Upload ผ่าน แต่ LED ไม่ติด | ตรวจว่าขา LED ตรงรุ่น แล้วใช้วงจร LED ภายนอกตามขั้นที่ 6 |
| Serial เงียบหรือตัวอักษรเพี้ยน | เลือก 115200 และตรวจพอร์ต USB กับ USB CDC ของ S3 อีกครั้ง |

**ส่งงาน** ถ่ายรูป Blink ที่ทำงาน หรือเก็บภาพ Serial Monitor ที่เห็น `ESP32 ready`

[ที่มาภาพหน้าจอ](images/README.md)
