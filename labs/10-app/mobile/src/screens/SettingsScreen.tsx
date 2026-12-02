import React, { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Switch, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Button, Card, Field, Icon, IconButton, Pill, Screen } from '../components';
import { useHome } from '../context';
import { colors, styles } from '../theme';
import { validateSettings } from '../domain/validation';

export function SettingsScreen({ done }: { done: () => void }) {
  const { controller, state } = useHome();
  const initial = state.settings;
  const [host, setHost] = useState(initial?.host ?? 'broker.emqx.io');
  const [port, setPort] = useState(String(initial?.port ?? 8084));
  const [path, setPath] = useState(initial?.path ?? '/mqtt');
  const [autoConnect, setAuto] = useState(initial?.autoConnect ?? true);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [copied, setCopied] = useState(false);
  const dirty = host !== initial?.host || port !== String(initial?.port) || path !== initial?.path || autoConnect !== initial?.autoConnect;
  const backRef = useRef<() => void>(() => undefined);
  const back = () => {
    if (busy) return;
    if (!dirty) done();
    else Alert.alert('ยังไม่ได้บันทึก', 'ทิ้งการเปลี่ยนแปลงการตั้งค่าหรือไม่?', [
      { text: 'อยู่ต่อ', style: 'cancel' }, { text: 'ทิ้งการแก้ไข', style: 'destructive', onPress: done },
    ]);
  };
  backRef.current = back;
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => { backRef.current(); return true; });
    return () => sub.remove(); }, []);
  const save = async () => {
    if (!initial) { setError('ฐานข้อมูลยังไม่พร้อม กรุณากลับไปลองอ่านข้อมูลใหม่'); return; }
    setBusy(true); setError('');
    try {
      if (!/^\d+$/.test(port)) throw new Error('Port ต้องเป็นตัวเลขจำนวนเต็ม');
      await controller.saveSettings(validateSettings({ ...initial, host, port: Number(port), path, autoConnect }));
      Alert.alert('บันทึกการตั้งค่าแล้ว', state.devices.length ? 'กำลังเชื่อมต่อด้วยค่าที่บันทึก ตรวจสถานะบนหน้าหลักได้' : 'เพิ่มอุปกรณ์บนหน้าหลักเพื่อเริ่มรับข้อมูล');
      done();
    } catch (e) { setError(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ'); }
    finally { setBusy(false); }
  };
  const clear = () => Alert.alert('ล้างประวัติ?', 'ลบประวัติ sensor และคำสั่งทั้งหมด ชื่ออุปกรณ์และการตั้งค่ายังอยู่ โดยไม่ส่งคำสั่งเปลี่ยน Relay', [
    { text: 'ยกเลิก', style: 'cancel' }, { text: 'ล้างประวัติ', style: 'destructive', onPress: () => {
      setBusy(true);
      void controller.clearHistory().then(() => Alert.alert('ล้างประวัติแล้ว'))
        .catch(e => setError(String(e.message))).finally(() => setBusy(false));
    } },
  ]);
  return <Screen title="ตั้งค่า" onBack={back}>
    <Card>
      <View style={{ gap: 16 }}>
        <Text style={styles.heading}>การเชื่อมต่อ MQTT</Text>
        <View style={[styles.row, { justifyContent: 'space-between' }]}><Text style={styles.secondary}>Protocol</Text><Text style={styles.body}>WSS</Text></View>
        <Field label="Host" value={host} onChangeText={setHost} autoCapitalize="none" autoCorrect={false} testID="broker-host" editable={!busy} />
        <View style={[styles.row, { alignItems: 'flex-start' }]}>
          <View style={{ flex: 1 }}><Field label="Port" value={port} onChangeText={setPort} keyboardType="number-pad" maxLength={5} testID="broker-port" editable={!busy} /></View>
          <View style={{ flex: 2 }}><Field label="Path" value={path} onChangeText={setPath} autoCapitalize="none" autoCorrect={false} testID="broker-path" editable={!busy} /></View>
        </View>
        <View>
          <Text style={styles.label}>Client ID</Text>
          <View style={[styles.row, { backgroundColor: colors.surface, borderRadius: 14, paddingLeft: 12 }]}>
            <Text style={[styles.caption, { flex: 1 }]} numberOfLines={2}>{initial ? `rn_${initial.installationId}` : 'กำลังอ่านข้อมูล'}</Text>
            <IconButton icon={copied ? 'checkmark' : 'copy-outline'} label={copied ? 'คัดลอกแล้ว' : 'คัดลอก Client ID'}
              onPress={() => { if (initial) void Clipboard.setStringAsync(`rn_${initial.installationId}`)
                .then(() => setCopied(true)).catch(() => setError('คัดลอกไม่สำเร็จ')); }} />
          </View>
          {copied ? <Text style={styles.caption}>คัดลอก Client ID แล้ว</Text> : null}
        </View>
        <View style={[styles.row, { justifyContent: 'space-between' }]}><Text style={[styles.body, { flex: 1 }]}>เชื่อมต่ออัตโนมัติ</Text>
          <Switch value={autoConnect} onValueChange={setAuto} disabled={busy} accessibilityLabel="เชื่อมต่ออัตโนมัติ"
            trackColor={{ false: '#CBD5E1', true: colors.blue }} thumbColor="#FFFFFF" /></View>
        <Pill text={state.connection === 'connected' ? 'เชื่อมต่อ Broker แล้ว' : state.connection === 'connecting' ? 'กำลังเชื่อมต่อ' : 'ยังไม่เชื่อมต่อ Broker'}
          tone={state.connection === 'connected' ? 'green' : 'neutral'} />
        {state.connectionError ? <Text style={styles.error}>{state.connectionError}</Text> : null}
        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        <Button busy={busy} onPress={() => { void save(); }} testID="save-settings">บันทึกและเชื่อมต่อ</Button>
      </View>
    </Card>
    <Card>
      <View style={{ gap: 12 }}>
        <View style={styles.row}><Icon name="server-outline" color={colors.blue} />
          <Text style={styles.heading}>ข้อมูลในโทรศัพท์</Text></View>
        <Text style={styles.body}>SQLite · {state.counts.devices} อุปกรณ์</Text>
        <Text style={styles.secondary}>{state.counts.samples.toLocaleString()} รายการ sensor ที่บันทึกไว้</Text>
        <Text style={styles.caption}>สูงสุด 10,000 รายการ / บอร์ด และไม่เกิน 7 วัน{'\n'}คำสั่ง 1,000 · เหตุการณ์ 500 รายการ / บอร์ด</Text>
        <Button secondary disabled={busy} onPress={clear} testID="clear-history">ล้างประวัติ</Button>
      </View>
    </Card>
    <Text style={[styles.caption, { textAlign: 'center' }]}>Public broker · ห้ามส่งข้อมูลส่วนตัว{'\n'}ไม่เก็บ Wi-Fi password ของ ESP32 ในแอป</Text>
  </Screen>;
}
