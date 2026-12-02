import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import { Button, Card, Icon, Pill, type IconName } from '../components';
import { colors, styles } from '../theme';
import { type RunAction } from './Dashboard';
import { publicHeader, type Broker, type Device, type DeviceState, type PublicEvent } from './models';
import { security } from './native';
import securityArtwork from '../../assets/lab09-security-card-ai.png';

export type SettingsPage = 'manage' | 'brokers' | 'security';

const sections = [
  { page: 'manage', label: 'จัดการอุปกรณ์', description: 'ย้าย Broker และลบอุปกรณ์ในโทรศัพท์', icon: 'hardware-chip-outline' },
  { page: 'brokers', label: 'MQTT Broker', description: 'โปรไฟล์และการทดสอบการเชื่อมต่อ', icon: 'server-outline' },
  { page: 'security', label: 'ความปลอดภัย', description: 'เซสชัน คลังคีย์ และการกู้คืน', icon: 'shield-checkmark-outline' },
] as const satisfies readonly { page: SettingsPage; label: string; description: string; icon: IconName }[];

export function SettingsMenu({ onOpen, version }: { onOpen: (page: SettingsPage) => void; version: string }) {
  return <>
    <View style={local.menu}>
      {sections.map(({ page, label, description, icon }) =>
        <Pressable key={page} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={description}
          onPress={() => onOpen(page)} style={({ pressed }) => [local.row, pressed && local.pressed]}>
          <View style={local.icon}><Icon name={icon} color={colors.blue} /></View>
          <View style={local.copy}>
            <Text style={styles.heading}>{label}</Text>
            <Text style={styles.caption}>{description}</Text>
          </View>
          <Icon name="chevron-forward" size={18} />
        </Pressable>)}
    </View>
    <View style={local.settingsFooter}>
      <Image accessible={false} source={securityArtwork} resizeMode="contain" style={local.footerArtwork} />
      <View style={local.footerCopy}>
        <Text style={styles.heading}>S3 HomeGuard</Text>
        <Text style={styles.caption}>จับคู่ใกล้ตัว · ควบคุมหลังยืนยันตัวตน</Text>
        <Text style={styles.caption}>เวอร์ชัน {version}</Text>
      </View>
    </View>
  </>;
}

export function DeviceSettings({ device, broker, state, run, onMigrate, onForget }: {
  device: Device; broker?: Broker; state?: DeviceState; run: RunAction;
  onMigrate: () => void; onForget: () => void;
}) {
  return <>
    <Card><View style={local.stack}>
      <Text style={styles.heading}>ข้อมูลอุปกรณ์</Text>
      <Text style={styles.secondary}>Device UUID</Text>
      <Text selectable style={styles.body}>{device.deviceId}</Text>
      <Text style={styles.secondary}>MQTT Broker</Text>
      <Text style={styles.body}>{broker?.label ?? 'Broker ไม่พร้อม'}{broker ? ` · ${broker.host}` : ''}</Text>
    </View></Card>
    <Card><View style={local.stack}>
      <Text style={styles.heading}>ย้าย Broker</Text>
      {device.pendingBroker ? <>
        <Pill text="รอตรวจโปรไฟล์ใหม่" tone="amber" />
        <Button secondary onPress={() => { void run(() => security.connect(device.handle, true)); }}>ทดสอบ Broker ใหม่</Button>
        <Button disabled={!state?.authenticated || !state.candidate || state.pending}
          onPress={() => { void run(() => security.commitBroker(device.handle)); }}>ยืนยันใช้ Broker ใหม่</Button>
        <Button secondary disabled={!state?.authenticated || state.pending}
          onPress={() => { void run(() => security.rollbackBroker(device.handle)); }}>ยกเลิกการย้าย</Button>
        <Button secondary onPress={() => { void run(() => security.connect(device.handle, false)); }}>เปิดเซสชันผ่าน Broker เดิม</Button>
        <Text style={styles.caption}>หากโปรไฟล์ใหม่เชื่อมไม่ได้ ให้เปิดเซสชันผ่าน Broker เดิมเพื่อยกเลิกการย้าย</Text>
      </> : <Button secondary onPress={onMigrate}>ย้ายไป Broker อื่น</Button>}
    </View></Card>
    <Button danger secondary onPress={onForget}>ลบข้อมูลอุปกรณ์บนโทรศัพท์</Button>
  </>;
}

export function SecuritySettings({ device, broker, run }: { device?: Device; broker?: Broker; run: RunAction }) {
  const [selfTest, setSelfTest] = useState('');
  const [testing, setTesting] = useState(false);
  async function test() {
    setTesting(true);
    setSelfTest('');
    try {
      await run(async () => {
        const result = await security.selfTest();
        setSelfTest(result.hkdf && result.aesGcm && result.rejectTag && result.srpPacket ? 'PASS • HKDF / AES-GCM / SRP packet' : 'FAIL');
      });
    } finally {
      setTesting(false);
    }
  }
  return <>
    <Card><View style={local.stack}>
      <Text style={styles.heading}>คลังคีย์และเซสชัน</Text>
      <Text style={styles.body}>เก็บคีย์ใน Android Keystore เซสชันควบคุมเปิดได้ 5 นาทีและล็อกเมื่อออกจากแอป</Text>
      <Button secondary onPress={() => { void run(() => security.disconnectAll()); }}>ล็อกและตัดทุกเซสชัน</Button>
      <Button busy={testing} onPress={() => { void test(); }}>ทดสอบ crypto ในโทรศัพท์</Button>
      {selfTest !== '' && <Text accessibilityLiveRegion="polite" style={styles.secondary}>{selfTest}</Text>}
    </View></Card>
    <Card><View style={local.stack}>
      <Text style={styles.heading}>เตรียม firmware / กู้คืน</Text>
      <Text style={styles.body}>ไฟล์ตั้งต้นมี UUID และข้อมูล Broker สาธารณะสำหรับเตรียมเฟิร์มแวร์</Text>
      {broker && <Button secondary onPress={() => { void run(async () => {
        await Clipboard.setStringAsync(publicHeader(device ?? { deviceId: Crypto.randomUUID() }, broker));
        Alert.alert('คัดลอก public-bootstrap.h แล้ว', 'นำไปวางบนคอมพิวเตอร์เพื่อเตรียมเฟิร์มแวร์');
      }); }}>คัดลอก public-bootstrap.h</Button>}
      <Text style={styles.caption}>หากโทรศัพท์หาย ให้ตั้งรีเลย์เป็น OFF ล้างเจ้าของที่บอร์ด จับคู่ใหม่ และเพิกถอนบัญชี Broker เดิม</Text>
    </View></Card>
  </>;
}

export function ActivityLog({ events, run, version }: { events: PublicEvent[]; run: RunAction; version: string }) {
  if (events.length === 0) return <Card><View style={local.stack}>
    <Icon name="time-outline" color={colors.blue} />
    <Text style={styles.heading}>ยังไม่มีประวัติ</Text>
    <Text style={styles.secondary}>สถานะการยืนยันอุปกรณ์และบันทึกของ Broker จะแสดงที่นี่</Text>
  </View></Card>;
  return <>
    <View style={local.menu}>
      {events.map((event, index) => <View key={`${event.time}-${index}`} style={local.row}>
        <View style={local.icon}><Icon name="time-outline" color={colors.blue} size={19} /></View>
        <View style={local.copy}>
          <Text style={styles.body}>{event.code}</Text>
          <Text style={styles.caption}>{new Date(event.time).toLocaleString('th-TH')}</Text>
        </View>
      </View>)}
    </View>
    <Button secondary onPress={() => { void run(async () => {
      await Clipboard.setStringAsync(JSON.stringify({ app: 'S3 HomeGuard', version, events }, null, 2));
      Alert.alert('คัดลอกประวัติแล้ว');
    }); }}>คัดลอกบันทึกสำหรับตรวจสอบ</Button>
  </>;
}

const local = StyleSheet.create({
  menu: { gap: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.border },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 72, backgroundColor: '#FFFFFF', padding: 13 },
  icon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.blueLight, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  pressed: { backgroundColor: colors.blueLight },
  stack: { gap: 10 },
  settingsFooter: { marginTop: 'auto', justifyContent: 'center', padding: 16, minHeight: 117,
    borderWidth: 1, borderColor: colors.border, borderRadius: 19, backgroundColor: '#EEF5FF', overflow: 'hidden' },
  footerCopy: { width: '68%', gap: 3 },
  footerArtwork: { position: 'absolute', right: 3, width: 106, height: 106 },
});
