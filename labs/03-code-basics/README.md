# แล็บ 03 · เขียนโค้ด Arduino ทีละส่วน

[← แล็บก่อนหน้า](../02-arduino-ide/README.md) · [สารบัญ](../../README.md) · [แล็บถัดไป →](../04-led-relay/README.md)

**เป้าหมาย** ค่อย ๆ สร้างโปรแกรมนับเลขใน Serial Monitor ตั้งแต่โครงสร้างเปล่าจนเรียกฟังก์ชันของตัวเอง

สร้าง sketch ใหม่แล้วบันทึกชื่อ `SerialCounter` ใช้ **sketch เดิมต่อทุกข้อ** และตั้ง Serial Monitor ที่ **115200** ทุกครั้งที่แก้ ให้ Verify → Upload → ดูผลก่อนทำข้อถัดไป หากติด ให้เปิดไฟล์ตรวจคำตอบของขั้นนั้นเพื่อเทียบตำแหน่งที่แก้

## 1. วางโครงสร้าง

แทนโค้ดใน sketch ใหม่ด้วยโค้ดนี้แล้วกด Verify [ไฟล์ขั้น 1](code/Step01Structure/Step01Structure.ino)

```cpp
void setup() {
}

void loop() {
}
```

Arduino เรียก `setup()` ครั้งเดียวหลังเปิดเครื่องหรือ Reset แล้วเรียก `loop()` ซ้ำไปเรื่อย ๆ ปีกกา `{ }` ครอบคำสั่งของแต่ละฟังก์ชัน ส่วน `void` หมายถึงฟังก์ชันไม่มีค่าที่ส่งกลับ ขั้นนี้ควร Verify ผ่าน

## 2. ให้เห็นว่าอะไรทำครั้งเดียวและอะไรทำซ้ำ

ใส่สองบรรทัดนี้ **ใน `setup()` เดิม** [ไฟล์ขั้น 2](code/Step02Serial/Step02Serial.ino)

```cpp
Serial.begin(115200);
Serial.println("Start");  // This line runs once after reset.
```

ใส่สองบรรทัดนี้ **ใน `loop()` เดิม**

```cpp
Serial.println("Tick");
delay(1000);
```

`println()` พิมพ์แล้วขึ้นบรรทัดใหม่ `delay(1000)` รอ 1,000 มิลลิวินาทีหรือ 1 วินาที ปิดท้ายคำสั่งด้วย `;` ข้อความหลัง `//` เป็นคอมเมนต์ บอร์ดจะข้ามไป ส่วน `/* … */` ใช้ครอบคอมเมนต์หลายบรรทัด หลังเปิด Serial Monitor กด EN/RESET แล้วดู `Start` หนึ่งครั้ง ตามด้วย `Tick` ทุกวินาที

## 3. ให้โปรแกรมจำตัวเลข

เพิ่ม `int count = 0;` เหนือ `setup()` แล้วเปลี่ยนเฉพาะ `Serial.println("Tick");` ใน `loop()` เป็นสองบรรทัดนี้ [ไฟล์ขั้น 3](code/Step03Variable/Step03Variable.ino)

```cpp
count = count + 1;
Serial.println(count);
```

`int` คือชนิดข้อมูลจำนวนเต็ม `count` เป็นชื่อตัวแปร และ `= 0` คือค่าเริ่มต้นที่กำหนดให้มัน ตัวแปรที่ประกาศนอกฟังก์ชันอยู่ต่อระหว่างรอบ `loop()` ควรเห็น `1`, `2`, `3` ทีละบรรทัด

## 4. ใช้ if/else เลือกข้อความ

เติมส่วนนี้หลัง `Serial.println(count);` และก่อน `delay(1000);` [ไฟล์ขั้น 4](code/Step04Condition/Step04Condition.ino)

```cpp
if (count >= 3) {
  Serial.println("Target reached");
} else {
  Serial.println("Keep counting");
}
```

`if` ทำงานเมื่อเงื่อนไขในวงเล็บเป็นจริง ส่วน `else` ทำงานเมื่อเงื่อนไขเป็นเท็จ `>=` คือมากกว่าหรือเท่ากับ ถ้าจะตรวจว่าเท่ากันให้ใช้ `==` ส่วน `=` ใช้กำหนดค่า รอบ 1 และ 2 ควรเห็น `Keep counting` ตั้งแต่รอบ 3 ควรเห็น `Target reached`

## 5. ใช้ for ทำซ้ำตามจำนวนครั้ง

เติมหลัง `Serial.println("Start");` ใน `setup()` [ไฟล์ขั้น 5](code/Step05For/Step05For.ino)

```cpp
for (int i = 1; i <= 3; i++) {
  Serial.print("Ready ");
  Serial.println(i);
}
```

เริ่มจาก `i = 1` ทำซ้ำขณะที่ `i <= 3` และใช้ `i++` เพิ่มทีละหนึ่งหลังจบรอบ `i` ใช้ได้ในลูปนี้ หลัง Reset ควรเห็น `Ready 1`, `Ready 2`, `Ready 3` หนึ่งชุดก่อนเริ่มนับ โปรแกรมยังเรียก `loop()` ต่อไปเรื่อย ๆ ส่วน `for` ชุดนี้จบเองเมื่อครบสามรอบ

## 6. ตั้งชื่อให้ค่าคงที่ด้วย #define

เพิ่มสองบรรทัดนี้ไว้บนสุด ก่อนประกาศ `count` [ไฟล์ขั้น 6](code/Step06Define/Step06Define.ino)

```cpp
#include <Arduino.h>
#define REPORT_AT 3
```

เปลี่ยน `count >= 3` ในข้อ 4 เป็น `count >= REPORT_AT` แล้วลองแก้ค่าที่นิยามจาก `3` เป็น `5` และ Upload ใหม่ ข้อความควรเปลี่ยนเมื่อถึงรอบ 5

บรรทัดที่ขึ้นต้นด้วย `#` เป็นคำสั่ง preprocessor ที่ประมวลผลก่อนคอมไพล์ `#include` นำเข้าประกาศจากไฟล์ header (IDE เตรียม Arduino.h ให้กับ sketch อยู่แล้ว ตัวอย่างนี้เขียนให้เห็นตำแหน่ง) ส่วน `#define` ใช้รูปแบบ `#define ชื่อ ค่า` ไม่ใส่ `=` หรือ `;` ไล่หา `REPORT_AT` ในโค้ดแล้วลองอ่านแทนด้วยค่าที่กำหนด

## 7. แยกฟังก์ชันย่อยที่ทำงานหนึ่งอย่าง

ย้ายส่วนพิมพ์ตัวเลขและ `if/else` จาก `loop()` ไปไว้ในฟังก์ชันใหม่เหนือ `setup()` ใช้ `value` เป็นชื่อค่าที่ฟังก์ชันได้รับ [ไฟล์ขั้น 7](code/Step07Function/Step07Function.ino)

```cpp
void printCount(int value) {
  Serial.println(value);

  if (value >= REPORT_AT) {
    Serial.println("Target reached");
  } else {
    Serial.println("Keep counting");
  }
}
```

จากนั้นให้ `loop()` เหลือสามคำสั่งตามนี้ โดยคง `setup()` จากขั้น 5 ไว้เหมือนเดิม

```cpp
void loop() {
  count = count + 1;
  printCount(count);
  delay(1000);
}
```

`int value` คือพารามิเตอร์ เมื่อเรียก `printCount(count)` ค่าปัจจุบันของ `count` ถูกส่งเข้าไปให้ฟังก์ชัน ผลควรเหมือนข้อ 6 ลองเปลี่ยนข้อความหนึ่งจุดแล้วอัปโหลดใหม่เพื่อดูว่าพิมพ์จากฟังก์ชันไหน

**ส่งงาน** แนบ sketch ที่ทำถึงข้อ 7 และภาพ Serial Monitor ที่เห็นเลขก่อนกับหลังถึงเกณฑ์ บอกด้วยว่าบรรทัดไหนควบคุมเกณฑ์
