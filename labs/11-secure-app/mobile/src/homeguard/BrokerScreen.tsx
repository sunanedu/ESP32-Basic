import { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Button, Card, Field, Pill } from '../components';
import { styles } from '../theme';
import { security } from './native';
import { errorText, type Broker } from './models';
const empty = { label: '', host: '', port: '8883', transport: 'tls' as 'tls' | 'wss', path: '/mqtt', mode: 'private' as 'public-lab' | 'private', username: '', password: '', ca: '' };
export function BrokerScreen({ brokers, refresh }: { brokers: Broker[]; refresh: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [probing, setProbing] = useState('');
  const [probeResult, setProbeResult] = useState<Record<string, string>>({});
  useEffect(() => { void security.secretScreen(editing).catch(() => undefined); return () => { void security.secretScreen(false).catch(() => undefined); }; }, [editing]);
  async function save() {
    if (!form.label.trim() || !form.host.trim() || !/^[a-zA-Z0-9.-]+$/.test(form.host) || !/^[0-9]+$/.test(form.port) || +form.port < 1 || +form.port > 65535) {
      Alert.alert('ตรวจข้อมูล', 'กรอกชื่อโปรไฟล์ hostname และ port ที่ถูกต้อง ไม่ใส่ https:// ใน hostname'); return;
    }
    try {
      setBusy(true); await security.saveBroker(JSON.stringify({ ...form, label: form.label.trim(), port: Number(form.port) }));
      setForm(empty); setEditing(false); await refresh();
    } catch (error) { Alert.alert('บันทึกไม่ได้', errorText(error)); }
    finally { setBusy(false); }
  }
  return <>
    <Text style={styles.secondary}>เลือกผู้ให้บริการได้เอง คีย์อุปกรณ์แยกจากบัญชี broker การย้ายอุปกรณ์ต้องยืนยันใกล้บอร์ด</Text>
    {brokers.map(broker => <Card key={broker.id}><View style={{ gap: 12 }}>
      <View style={styles.row}><Text style={[styles.heading, { flex: 1 }]}>{broker.label}</Text><Pill text={broker.mode === 'public-lab' ? 'ห้องเรียน' : 'Private'} tone={broker.mode === 'public-lab' ? 'amber' : 'green'} /></View>
      <Text style={styles.body}>{broker.host}:{broker.port}</Text>
      <Text style={styles.caption}>{broker.transport.toUpperCase()} • {broker.hasCredentials ? 'มีบัญชีเฉพาะ' : 'ไม่มีบัญชี'}{broker.transport === 'wss' ? ` • ${broker.path}` : ''}</Text>
      {broker.mode === 'public-lab' && <Text style={styles.caption}>Broker สาธารณะ ไม่มี ACL แยกผู้ใช้ ใช้ทดลองเท่านั้น</Text>}
      <Button secondary busy={probing === broker.id} onPress={() => {
        setProbing(broker.id);
        void security.probeBroker(broker.id).then(() => setProbeResult(previous => ({ ...previous, [broker.id]: 'TLS + MQTT ผ่าน • ยังไม่ใช่การยืนยัน ESP' })))
          .catch(() => setProbeResult(previous => ({ ...previous, [broker.id]: 'เชื่อมต่อไม่ผ่าน ตรวจ host / port / CA / บัญชี' }))).finally(() => setProbing(''));
      }}>ทดสอบการเชื่อมต่อ TLS</Button>
      {probeResult[broker.id] && <Text accessibilityLiveRegion="polite" style={styles.caption}>{probeResult[broker.id]}</Text>}
      <Button secondary onPress={() => {
        Alert.alert('ลบโปรไฟล์', broker.label, [{ text: 'ยกเลิก', style: 'cancel' }, { text: 'ลบ', style: 'destructive', onPress: () => { void security.deleteBroker(broker.id).then(refresh).catch(error => Alert.alert('ลบไม่ได้', errorText(error))); } }]);
      }}>ลบโปรไฟล์ที่ไม่ได้ใช้</Button>
    </View></Card>)}
    {!editing && <Button onPress={() => setEditing(true)}>เพิ่มโปรไฟล์ broker</Button>}
    {editing && <Card><View style={{ gap: 14 }}>
      <Field label="ชื่อโปรไฟล์" value={form.label} onChangeText={label => setForm({ ...form, label })} />
      <Field label="Hostname" value={form.host} onChangeText={host => setForm({ ...form, host })} autoCapitalize="none" autoCorrect={false} placeholder="mqtt.example.com" />
      <View style={styles.row}><Button secondary={form.transport !== 'tls'} onPress={() => setForm({ ...form, transport: 'tls', port: '8883' })}>TLS</Button>
        <Button secondary={form.transport !== 'wss'} onPress={() => setForm({ ...form, transport: 'wss', port: '8084' })}>WSS</Button></View>
      <Field label="Port" value={form.port} onChangeText={port => setForm({ ...form, port })} keyboardType="number-pad" />
      {form.transport === 'wss' && <Field label="WebSocket path" value={form.path} onChangeText={path => setForm({ ...form, path })} autoCapitalize="none" />}
      <View style={styles.row}><Button secondary={form.mode !== 'private'} onPress={() => setForm({ ...form, mode: 'private' })}>Private</Button>
        <Button secondary={form.mode !== 'public-lab'} onPress={() => setForm({ ...form, mode: 'public-lab' })}>Public lab</Button></View>
      <Field label="บัญชีของโทรศัพท์" value={form.username} onChangeText={username => setForm({ ...form, username })} autoCapitalize="none" autoCorrect={false} />
      <Field label="รหัสบัญชี broker" value={form.password} onChangeText={password => setForm({ ...form, password })} secureTextEntry autoCapitalize="none" />
      <Field label="CA certificate (PEM)" value={form.ca} onChangeText={ca => setForm({ ...form, ca })} multiline numberOfLines={4} maxLength={16000}
        helper="วาง CA จากผู้ให้บริการ หรือเว้นว่างเพื่อใช้ CA ที่ Android เชื่อถือ ไม่ปิดการตรวจ certificate" style={{ minHeight: 100 }} autoCapitalize="none" autoCorrect={false} />
      <Button onPress={() => { void save(); }} busy={busy}>บันทึกในคลังคีย์</Button>
      <Button secondary disabled={busy} onPress={() => { setEditing(false); setForm(empty); }}>ยกเลิก</Button>
    </View></Card>}
  </>;
}
