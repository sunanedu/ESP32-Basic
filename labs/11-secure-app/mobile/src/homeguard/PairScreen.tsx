import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, PermissionsAndroid, Platform, Text, View } from 'react-native';
import { Button, Card, Field, Screen } from '../components';
import { colors, styles } from '../theme';
import { security } from './native';
import { errorText, validatePair, type Broker, type Device, type PairRequest, type ProvisionEvent } from './models';

const stages: Record<string, string> = {
  connecting: 'กำลังเชื่อมต่ออุปกรณ์ใกล้ตัว…', handshake: 'กำลังยืนยันรหัสกับอุปกรณ์…',
  authenticated: 'ยืนยันอุปกรณ์แล้ว กำลังส่งการตั้งค่าอย่างปลอดภัย…', scan_complete: 'ค้นหาครบแล้ว เลือกอุปกรณ์ด้านล่าง',
};
export function PairScreen({ brokers, existing, onBack, onDone }: {
  brokers: Broker[]; existing?: Device; onBack?: () => void; onDone: (handle: string) => Promise<void>;
}) {
  const [req, setReq] = useState<PairRequest>(() => ({ transport: 'ble', deviceId: existing?.deviceId ?? '', label: existing?.label ?? '',
    address: '', service: '', apSsid: '', apPassword: '', srpUsername: '', srpPassword: '', wifiSsid: '', wifiPassword: '',
    brokerId: '', deviceUsername: '', devicePassword: '', handle: existing?.handle }));
  const [found, setFound] = useState<ProvisionEvent[]>([]);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [stage, setStage] = useState('กดปุ่มที่ ESP32 ค้าง 2 วินาทีเพื่อเปิดหน้าต่างจับคู่');
  const mounted = useRef(true);
  const broker = brokers.find(value => value.id === req.brokerId);
  useEffect(() => {
    mounted.current = true;
    void security.secretScreen(true).catch(() => undefined);
    const subscription = security.addListener('onProvision', event => {
      if (event.stage === 'found') setFound(previous => [...previous.filter(value => value.address !== event.address), event]);
      if (event.stage === 'scan_complete' || event.stage === 'error') setScanning(false);
      if (stages[event.stage]) setStage(stages[event.stage]);
    });
    return () => { mounted.current = false; subscription.remove(); void security.cancelPairing().catch(() => undefined); void security.secretScreen(false).catch(() => undefined); };
  }, []);
  function set<K extends keyof PairRequest>(key: K, value: PairRequest[K]) { setReq(previous => ({ ...previous, [key]: value })); }
  async function permissions() {
    const keys: (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS][] = [];
    if (Number(Platform.Version) >= 31 && req.transport === 'ble') keys.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
    if (req.transport === 'softap' || Number(Platform.Version) < 31) keys.push(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION, PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    if (Number(Platform.Version) >= 33 && req.transport === 'softap') keys.push(PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES);
    const result = await PermissionsAndroid.requestMultiple(keys);
    return keys.every(key => result[key] === PermissionsAndroid.RESULTS.GRANTED);
  }
  async function scan() {
    try {
      if (!await permissions()) { Alert.alert('ต้องอนุญาตก่อน', 'อนุญาตค้นหาอุปกรณ์ใกล้ตัว แล้วลองใหม่'); return; }
      setFound([]); setScanning(true); setStage('กำลังค้นหา HG_ / PROV_ ใกล้ตัว…');
      await security.scanBle();
    } catch (error) { setScanning(false); Alert.alert('ค้นหาไม่ได้', errorText(error)); }
  }
  async function pair() {
    const problem = validatePair(req);
    if (problem) { Alert.alert('ตรวจข้อมูล', problem); return; }
    try {
      if (!await permissions()) { Alert.alert('ต้องอนุญาตก่อน', 'อนุญาตการเชื่อมต่อใกล้ตัวเพื่อจับคู่'); return; }
      setBusy(true);
      const paired = await security.provision(JSON.stringify(req));
      setReq(previous => ({ ...previous, srpPassword: '', wifiPassword: '', devicePassword: '', apPassword: '' }));
      Alert.alert(existing ? 'ส่งโปรไฟล์ใหม่แล้ว' : 'จับคู่สำเร็จ', existing ? 'ทดสอบและยืนยัน Broker ใหม่ในหน้าจัดการอุปกรณ์' : 'แตะการ์ดรีเลย์ที่หน้าหลักเพื่อยืนยันตัวตน');
      await onDone(paired.handle);
    } catch (error) {
      if (mounted.current) {
        const message = errorText(error);
        setStage(message);
        Alert.alert('ยังจับคู่ไม่สำเร็จ', message);
      }
    }
    finally { if (mounted.current) setBusy(false); }
  }
  return <Screen title={existing ? 'ย้าย Broker' : 'เพิ่มอุปกรณ์'} subtitle="ESP32-S3 • จับคู่ใกล้ตัว" onBack={busy ? undefined : onBack}>
    <Card>
      <Text style={styles.body}>เตรียมข้อมูลในฟอร์ม จากนั้นกดปุ่มบน ESP ค้าง 2 วินาที อ่านรหัสจาก Serial หรือ OLED แล้วแตะ «จับคู่» ท้ายฟอร์ม</Text>
      <Text style={styles.caption}>บอร์ดเปล่าใช้ BOOT · ชุดโมดูลใช้ GPIO18 · รหัสมีอายุ 120 วินาที</Text>
    </Card>
    <View style={styles.row}><Button onPress={() => set('transport', 'ble')} secondary={req.transport !== 'ble'} disabled={busy}>Bluetooth LE</Button>
      <Button onPress={() => set('transport', 'softap')} secondary={req.transport !== 'softap'} disabled={busy}>Wi-Fi SoftAP</Button></View>
    <Card><View style={{ gap: 14 }}>
      {req.transport === 'ble' ? <>
        <Button onPress={() => { void scan(); }} busy={scanning} disabled={busy}>ค้นหาอุปกรณ์ใกล้ตัว</Button>
        {found.map(value => <Button key={value.address} secondary onPress={() => { set('address', value.address ?? ''); set('service', value.service ?? ''); }}>
          {`${value.name} • ${value.rssi ?? ''} dBm`}</Button>)}
        <Field label="BLE address" value={req.address} onChangeText={value => set('address', value)} autoCapitalize="none" placeholder="AA:BB:CC:DD:EE:FF" editable={!busy} />
        <Field label="Service UUID" value={req.service} onChangeText={value => set('service', value)} autoCapitalize="none" helper="เลือกจากผลค้นหา หรืออ่านจาก Serial ของบอร์ด" editable={!busy} />
      </> : <>
        <Field label="ชื่อ Wi-Fi ชั่วคราวของ ESP" value={req.apSsid} onChangeText={value => set('apSsid', value)} placeholder="HG_…" autoCapitalize="none" editable={!busy} />
        <Field label="รหัส Wi-Fi ชั่วคราว" value={req.apPassword} onChangeText={value => set('apPassword', value)} secureTextEntry editable={!busy} helper="Android จะขอให้ยืนยันการเชื่อมต่อเครือข่าย" />
      </>}
      <Field label="Device UUID จากบอร์ด" value={req.deviceId} onChangeText={value => set('deviceId', value.trim().toLowerCase())} autoCapitalize="none" editable={!busy && !existing} />
      <Field label="ชื่ออุปกรณ์" value={req.label} onChangeText={value => set('label', value)} maxLength={60} editable={!busy} />
      <Field label="Security2 username" value={req.srpUsername} onChangeText={value => set('srpUsername', value)} autoCapitalize="none" editable={!busy} />
      <Field label="Security2 password จาก OLED / Serial" value={req.srpPassword} onChangeText={value => set('srpPassword', value)} secureTextEntry editable={!busy} helper="รหัสสุ่มเฉพาะเครื่องอย่างน้อย 16 ตัว ไม่ใช่ Wi-Fi password" />
    </View></Card>
    {!existing && <Card><View style={{ gap: 14 }}><Text style={styles.heading}>Wi-Fi บ้านสำหรับ ESP32</Text>
      <Field label="Wi-Fi SSID" value={req.wifiSsid} onChangeText={value => set('wifiSsid', value)} autoCapitalize="none" editable={!busy} />
      <Field label="Wi-Fi password" value={req.wifiPassword} onChangeText={value => set('wifiPassword', value)} secureTextEntry editable={!busy} />
    </View></Card>}
    <Card><View style={{ gap: 12 }}><Text style={styles.heading}>โปรไฟล์ broker ที่จะส่งให้ ESP</Text>
      {brokers.filter(value => !existing || value.id !== existing.brokerId).map(value => <Button key={value.id} secondary={value.id !== req.brokerId} disabled={busy} onPress={() => set('brokerId', value.id)}>{value.label}</Button>)}
      {brokers.length === 0 && <Text style={styles.secondary}>เพิ่มโปรไฟล์ในหน้า Broker ก่อน</Text>}
      {broker?.mode === 'private' && <><Field label="บัญชี broker สำหรับ ESP" value={req.deviceUsername} onChangeText={value => set('deviceUsername', value)} autoCapitalize="none" editable={!busy} />
        <Field label="รหัสบัญชี broker ของ ESP" value={req.devicePassword} onChangeText={value => set('devicePassword', value)} secureTextEntry editable={!busy} helper="ใช้บัญชีต่างจากโทรศัพท์และกำหนด ACL แยก" /></>}
    </View></Card>
    <View style={{ gap: 8 }}>
      <Text accessibilityLiveRegion="polite" style={styles.caption}>{stage}</Text>
      <View style={[styles.row, { justifyContent: 'flex-end', flexWrap: 'wrap' }]}>
        {busy ? <>
          <ActivityIndicator color={colors.blue} />
          <Button secondary onPress={() => { void security.cancelPairing(); }}>ยกเลิกการจับคู่</Button>
        </> : <Button onPress={() => { void pair(); }}>{existing ? 'ส่งโปรไฟล์ใหม่' : 'จับคู่'}</Button>}
      </View>
    </View>
  </Screen>;
}
