import React, { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, Text, View } from 'react-native';
import { Button, Card, Field, Icon, profileIcon, Screen } from '../components';
import { useHome } from '../context';
import { colors, styles } from '../theme';
import { validateDevice } from '../domain/validation';
import type { DeviceInput, IconKey } from '../domain/models';

export function DeviceForm({ id, done }: { id?: string; done: () => void }) {
  const { controller, state } = useHome();
  const device = state.devices.find(d => d.id === id);
  const initial = useRef<DeviceInput>(device ? { name: device.name, room: device.room,
    studentId: device.studentId, iconKey: device.iconKey, relay1Label: device.relay1Label, relay2Label: device.relay2Label }
    : { name: '', room: '', studentId: '', iconKey: 'home', relay1Label: 'ไฟสาธิต', relay2Label: 'โหลดสำรอง' });
  const [form, setForm] = useState(initial.current), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const dirty = JSON.stringify(form) !== JSON.stringify(initial.current);
  const backRef = useRef<() => void>(() => undefined);
  const back = () => {
    if (busy) return;
    if (!dirty) done();
    else Alert.alert('ยังไม่ได้บันทึก', 'ต้องการทิ้งการแก้ไขและกลับหน้าหลักหรือไม่?', [
      { text: 'อยู่ต่อ', style: 'cancel' }, { text: 'ทิ้งการแก้ไข', style: 'destructive', onPress: done },
    ]);
  };
  backRef.current = back;
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { backRef.current(); return true; });
    return () => listener.remove();
  }, []);
  const change = <K extends keyof DeviceInput>(key: K, value: DeviceInput[K]) => {
    setForm(current => ({ ...current, [key]: value })); setError('');
  };
  const save = async () => {
    setError(''); setBusy(true);
    try {
      await controller.saveDevice(validateDevice(form), id);
      done();
    } catch (e) { setError(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ'); }
    finally { setBusy(false); }
  };
  const remove = () => {
    if (!device || busy) return;
    Alert.alert(`ลบ ${device.name}?`, 'ลบ profile และประวัติของอุปกรณ์นี้จากโทรศัพท์ โดยไม่ส่งคำสั่งเปลี่ยน Relay', [
      { text: 'ยกเลิก', style: 'cancel' },
      { text: 'ลบจากโทรศัพท์', style: 'destructive', onPress: () => {
        setBusy(true);
        void controller.deleteDevice(device.id).then(done).catch(e => setError(String(e.message)))
          .finally(() => setBusy(false));
      } },
    ]);
  };
  return <Screen title={id ? 'แก้ไขอุปกรณ์' : 'เพิ่มอุปกรณ์'} onBack={back}>
    <Field label="ชื่ออุปกรณ์" value={form.name} onChangeText={v => change('name', v)}
      maxLength={40} placeholder="เช่น ชุดทดลอง 01" testID="device-name" editable={!busy} />
    <Field label="ห้อง / พื้นที่" value={form.room} onChangeText={v => change('room', v)}
      maxLength={40} placeholder="เช่น ห้องเรียน" testID="device-room" editable={!busy} />
    <Field label="STUDENT_ID" value={form.studentId} onChangeText={v => change('studentId', v)}
      autoCapitalize="none" autoCorrect={false} maxLength={24} placeholder="desk-a7f2"
      helper="ต้องตรงกับ firmware ESP32 · ตัวอักษรอังกฤษ เลข หรือขีดกลาง"
      editable={!id && !busy} testID="student-id" />
    <View>
      <Text style={styles.label}>ไอคอนอุปกรณ์</Text>
      <View style={[styles.row, { gap: 12 }]}>
        {(['home', 'thermometer', 'water', 'plug'] as IconKey[]).map(key => <Pressable key={key}
          accessibilityRole="radio" accessibilityLabel={`ไอคอน ${key}`}
          accessibilityState={{ selected: form.iconKey === key, disabled: busy }} disabled={busy}
          onPress={() => change('iconKey', key)} style={{ flex: 1, minHeight: 56, borderWidth: 1,
            borderRadius: 14, alignItems: 'center', justifyContent: 'center',
            borderColor: form.iconKey === key ? colors.blue : colors.border,
            backgroundColor: form.iconKey === key ? colors.blueLight : '#FFFFFF' }}>
          <Icon name={profileIcon[key]} color={form.iconKey === key ? colors.blue : colors.secondary} size={26} />
        </Pressable>)}
      </View>
    </View>
    <Card>
      <View style={styles.row}><View style={{ flex: 1 }}><Text style={styles.caption}>MQTT prefix</Text>
        <Text style={styles.body}>{`home/${form.studentId.trim() || '<student_id>'}`}</Text></View>
        {id ? <Icon name="lock-closed-outline" size={18} /> : null}</View>
    </Card>
    {id ? <>
      <Field label="ชื่อ Relay 1" value={form.relay1Label} onChangeText={v => change('relay1Label', v)} maxLength={30} editable={!busy} testID="relay-label-1" />
      <Field label="ชื่อ Relay 2" value={form.relay2Label} onChangeText={v => change('relay2Label', v)} maxLength={30} editable={!busy} testID="relay-label-2" />
    </> : null}
    {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
    <Button onPress={() => { void save(); }} busy={busy} testID="save-device">{id ? 'บันทึกการแก้ไข' : 'บันทึกอุปกรณ์'}</Button>
    <Button secondary onPress={back} disabled={busy}>ยกเลิก</Button>
    {id ? <Pressable onPress={remove} accessibilityRole="button" accessibilityLabel="ลบอุปกรณ์จากโทรศัพท์"
      disabled={busy} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }} testID="delete-device">
      <Text style={{ color: colors.red, fontWeight: '600', fontSize: 14 }}>ลบอุปกรณ์จากโทรศัพท์</Text>
    </Pressable> : <Text style={styles.caption}>บันทึกข้อมูลในโทรศัพท์ ไม่เปลี่ยน Wi-Fi หรือ firmware ของบอร์ด</Text>}
  </Screen>;
}
