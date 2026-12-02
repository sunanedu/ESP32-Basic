# เตรียม Windows สำหรับสร้างแอป Android

ใช้กับ [แล็บ 10 Smart Home](10-app/README.md) และ [แล็บ 11 S3 HomeGuard](11-secure-app/README.md) ทำครั้งเดียวต่อเครื่อง คำสั่งในใบงานใช้ PowerShell 7

## ขั้นที่ 1 · ติดตั้งเครื่องมือ

1. ติดตั้ง **Node.js 24 LTS**, **JDK 17**, **PowerShell 7** และ **Android Studio** เปิด PowerShell 7 จาก Start แล้วลอง `node -v`, `npm.cmd -v` และ `java -version` ผลของ Java ควรขึ้น 17 เครื่องต้นทางใช้ Node 24.19.0
2. เปิด Android Studio ที่หน้า Welcome เลือก **More Actions → SDK Manager** ถ้าเปิดโปรเจกต์อยู่ให้เลือก **Tools → SDK Manager**
3. จด **Android SDK Location** ของเครื่อง ในแท็บ **SDK Platforms** เลือก **Android API 37** ตามซอร์สชุดนี้
4. เข้าแท็บ **SDK Tools** เปิด **Show Package Details** แล้วเลือก **Android SDK Platform-Tools**, **Command-line Tools**, **Build-Tools 37.0.0**, **NDK (Side by side) 27.1.12297006** และ **CMake 3.31.6** คลิก **Apply** แล้วทำตามหน้าต่างติดตั้ง หากใช้ Emulator ให้เลือก **Android Emulator** ด้วย

[Node.js](https://nodejs.org/en/download) · [Eclipse Temurin JDK](https://adoptium.net/temurin/releases/?version=17) · [PowerShell สำหรับ Windows](https://learn.microsoft.com/en-us/powershell/scripting/install/install-powershell-on-windows) · [Android Studio และ SDK Manager](https://developer.android.com/studio/intro/update#sdk-manager)

## ขั้นที่ 2 · ตั้งค่า SDK และ Java ใน Windows

1. คลิก Start ค้น **Edit environment variables for your account** เปิดแล้วกด **New** ในส่วน User variables
2. สร้าง `ANDROID_HOME` ใส่ Android SDK Location จากขั้นก่อนหน้า สร้าง `JAVA_HOME` ใส่โฟลเดอร์ JDK 17 ที่มี `bin` อยู่ข้างใน
3. เลือก **Path → Edit → New** เพิ่ม `%ANDROID_HOME%\platform-tools` และ `%JAVA_HOME%\bin` แล้วกด **OK** เปิด PowerShell ใหม่และตรวจว่า `adb version` แสดงเวอร์ชัน และ `java -version` ยังเป็น 17

## ขั้นที่ 3 · เชื่อม Android ให้ ADB เห็น

1. บนโทรศัพท์ไป **ตั้งค่า → เกี่ยวกับโทรศัพท์ → หมายเลขบิลด์** แล้วแตะหมายเลขบิลด์ 7 ครั้ง บางเครื่องต้องเข้า **ข้อมูลซอฟต์แวร์** ก่อน
2. กลับไป **ตัวเลือกสำหรับนักพัฒนา → การแก้ไขข้อบกพร่อง USB (USB debugging)** เปิดไว้ เสียบสาย USB data แล้วเลือกอนุญาตบนเครื่องตัวเอง
3. รัน `adb devices -l` ควรเห็นรายการที่ลงท้ายด้วยสถานะ `device` ถ้าขึ้น `unauthorized` ให้ปลดล็อกหน้าจอและดูข้อความยืนยันบนโทรศัพท์
4. สำหรับแล็บ 10 ใช้ Emulator ได้ เปิด **Tools → Device Manager → Create Device** เลือก Android image แล้วกด **Start** แล็บ 11 ใช้โทรศัพท์ **Android 11 ขึ้นไป** สำหรับตรวจ BLE และล็อกหน้าจอ

[การเปิดตัวเลือกสำหรับนักพัฒนา](https://developer.android.com/studio/debug/dev-options) · [ADB](https://developer.android.com/tools/adb) · [Expo local Android build](https://docs.expo.dev/guides/local-app-development/)
