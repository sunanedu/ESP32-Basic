# แล็บ 11 · ทำ HomeGuard ของกลุ่มทีละช่วง

[← กลับใบงานหลัก](README.md)

ใช้สำเนา **HomeGuard** ของกลุ่มจากขั้นที่ 1 ซอร์สที่แนบมามีโมดูล Kotlin และเฟิร์มแวร์ที่ใช้ร่วมกันแล้ว ในใบงานนี้ให้ลองต่อหน้าแอปเข้ากับโมดูลทีละช่วงและตรวจว่าปุ่มยังล็อกตามเงื่อนไข

## ขั้นที่ 1 · เพิ่มข้อความสถานะของกลุ่มบนหน้าควบคุม

1. เปิด `src/homeguard/Dashboard.tsx` หา `const live`, `const ready` กับ `const opening` ลองอ่านค่าเหล่านี้เทียบกับ `canControl` ใน `src/homeguard/models.ts`
2. ใน Dashboard หา `{errorMessage &&` แล้วแทรก JSX ด้านล่างไว้ก่อนบรรทัดนั้น เพื่อให้ผู้ใช้รู้ว่าต้องทำอะไรระหว่างรอ

   ```tsx
   {opening ? (
     <Text style={styles.caption} accessibilityLiveRegion="polite">
       กำลังตรวจสิทธิ์กับบอร์ดของกลุ่ม
     </Text>
   ) : null}
   ```

3. กด **Ctrl+S** รัน `npm.cmd run typecheck` และ `npm.cmd test` แล้วเช็กการ์ดใน Release APK ตามใบงานหลัก ทดสอบทั้งก่อนยืนยันตัวตนและหลังกลับจากหน้า Home ของ Android

## ขั้นที่ 2 · ต่อหน้า Settings กับผลจาก Kotlin

1. เปิด `src/homeguard/Settings.tsx` หา `security.selfTest()` ดูว่าผลจาก native ถูกแสดงเป็นข้อความ PASS อย่างไร แล้วตามไปที่ `src/homeguard/native.ts` เพื่อดูจุดที่ React Native เรียก `HomeGuardSecurity`
2. ลองแก้ข้อความ PASS ให้มีชื่อกลุ่มโดยเก็บเงื่อนไขเดิม `hkdf`, `aesGcm`, `rejectTag` และ `srpPacket` ครบทั้งสี่ ตั้งชื่อไฟล์ APK ตาม `expo.version` ก่อนรัน build
3. เปิด **ตั้งค่า → ความปลอดภัย** จาก APK ที่สร้างใหม่ กด **ทดสอบ crypto ในโทรศัพท์** และจดผลจริง ถ้าขึ้น FAIL ให้หยุดที่จุดนี้แล้วตรวจ APK/โมดูลก่อน

## ขั้นที่ 3 · ต่อหน้าจับคู่กับเฟิร์มแวร์และตรวจสิทธิ์

1. เปิด `src/homeguard/PairScreen.tsx` ไล่เส้นทางจาก **ค้นหาอุปกรณ์ใกล้ตัว** ถึง **จับคู่** แล้วดูส่วนที่เรียก native bridge ตรวจว่าไฟล์ `ProvisioningBridge.kt` ยังอยู่ใน `modules/homeguard-security/android/src/main/java/expo/modules/homeguard/`
2. ทำขั้นจับคู่ BLE และเปิด Session ใน [แล็บ 11](README.md) ทดลองกดการ์ดคนละรอบกับการยืนยัน แล้วจด State ที่บอร์ดส่งกลับ เทียบกับ `canControl` ในโค้ด
3. กลับไปหน้า Home ของ Android แล้วเปิดแอปอีกครั้ง ทดสอบว่าแอปขอให้ยืนยันใหม่ เก็บภาพหน้าสถานะที่ไม่มีรหัสจับคู่หรือรหัส Wi‑Fi

## ขั้นที่ 4 · ทดลองกับโปรไฟล์ broker ของกลุ่มเมื่อผู้สอนเตรียมให้

1. ใน **ตั้งค่า → MQTT Broker → เพิ่มโปรไฟล์ broker** เลือก **Private** และ **TLS** กรอก hostname, port และ CA ตามค่าที่ผู้สอนให้ กรอกบัญชีของโทรศัพท์แล้วกด **บันทึกในคลังคีย์**
2. กด **ทดสอบการเชื่อมต่อ TLS** ให้ผ่านก่อนเลือกโปรไฟล์นี้ในหน้าจับคู่ รอบจับคู่ของบอร์ดให้ใช้บัญชี ESP แยกจากบัญชีโทรศัพท์ตามสิทธิ์ที่ผู้สอนตั้ง
3. ใช้ `status` จากบอร์ดและสถานะ Session จากแอปตรวจซ้ำ จดผลของ broker ส่วนตัวแยกจากรอบ broker ห้องเรียน

**ใช้ OpenCode ช่วยได้ทีละช่วง** เปิด `opencode` ในสำเนาที่แก้ แล้วให้บริบทเฉพาะหน้า UI กับสเปกที่จำเป็น ตัวอย่างข้อความ

> พาฉันทำขั้นเพิ่มข้อความสถานะใน Dashboard ของ HomeGuard อ่าน Dashboard.tsx, models.ts และหัวข้อ BUILD-OWN ที่ฉันให้ แก้เฉพาะป้ายสถานะตามผลจาก native bridge คง canControl, Security2, TLS, การเก็บคีย์ และเงื่อนไข Session เดิมไว้ จากนั้นตรวจ typecheck และหยุดให้ฉันทดสอบบน Android เอง

[คู่มือ OpenCode](https://opencode.ai/docs/)
