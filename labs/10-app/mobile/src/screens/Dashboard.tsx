import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { Button, Card, Icon, IconButton, Pill, profileIcon, Screen, Sheet } from '../components';
import { useHome } from '../context';
import { commandKey } from '../services/home-controller';
import { colors, styles } from '../theme';
import type { Channel } from '../domain/models';
import { sensorFresh } from '../domain/presence';

export function Dashboard({ add, edit, settings }: { add: () => void; edit: (id: string) => void; settings: () => void }) {
  const { controller, state } = useHome();
  const [history, setHistory] = useState(false), [select, setSelect] = useState(false);
  const device = state.devices.find(d => d.id === state.selectedId);
  const r = device ? state.runtime[device.id] : undefined;
  const online = device ? controller.isOnline(device.id) : 'unknown';
  const report = (error: unknown) => Alert.alert('ยังทำรายการไม่ได้', error instanceof Error ? error.message : 'กรุณาลองใหม่');
  const brokerLabels = { connected: 'Broker เชื่อมแล้ว', connecting: 'กำลังเชื่อม Broker',
    disconnected: 'Broker ไม่เชื่อมต่อ', error: 'Broker เชื่อมต่อไม่ได้' };
  const deviceLabels = { online: 'ESP32 ออนไลน์', unknown: 'ESP32 รอยืนยัน', stale: 'ESP32 ข้อมูลเก่า', offline: 'ESP32 ออฟไลน์' };
  const sensorCaption = !r?.sensor ? 'ยังไม่มีข้อมูล'
    : !sensorFresh(r, state.now) || online !== 'online' ? (r.sensor.valid ? 'ข้อมูลล่าสุดที่บันทึก' : 'อ่านค่าไม่ได้ · ข้อมูลบันทึก')
    : r.sensor.valid ? 'ข้อมูลสดจาก DHT11' : 'อ่านค่าไม่ได้';
  const time = (at: string) => new Date(at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const relay = (channel: Channel) => {
    if (!device || !r) return null;
    const value = r.relays[channel]?.value, pending = state.pending[commandKey(device.id, channel)];
    const enabled = controller.canSend(device.id, channel);
    return <Card key={channel}>
      <View style={styles.row}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: value === 'ON' ? colors.blueLight : colors.surface,
          alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={channel === 1 ? 'bulb-outline' : 'plug'} color={value === 'ON' ? colors.blue : colors.secondary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heading}>{channel === 1 ? device.relay1Label : device.relay2Label}</Text>
          <Text style={styles.caption}>{pending ? 'กำลังรอรายงาน…' : `Relay ${channel} · ${value === 'ON' ? 'เปิด' : value === 'OFF' ? 'ปิด' : 'ไม่ทราบ'}`}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Relay ${channel} ${value === 'ON' ? 'ปิด' : 'เปิด'}`}
          accessibilityState={{ disabled: !enabled, busy: !!pending }} disabled={!enabled}
          testID={`relay-${channel}`}
          onPress={() => { void controller.send(device.id, channel, value === 'ON' ? 'OFF' : 'ON').catch(report); }}
          style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center',
            justifyContent: 'center', borderWidth: 1, borderColor: value === 'ON' ? colors.blue : '#CBD5E1',
            backgroundColor: value === 'ON' ? (pressed ? '#1D4ED8' : colors.blue) : (pressed ? colors.surface : '#FFFFFF'),
            elevation: 0, opacity: !enabled ? 0.45 : 1 })}>
          {pending ? <ActivityIndicator color={value === 'ON' ? '#FFFFFF' : colors.blue} />
            : <Icon name="power-outline" color={value === 'ON' ? '#FFFFFF' : colors.secondary} size={24} />}
        </Pressable>
      </View>
    </Card>;
  };

  return <Screen title="Smart Home" subtitle="บ้านของฉัน" dashboard actions={<View style={styles.row}>
    <IconButton icon="add" label="เพิ่มอุปกรณ์" onPress={add} blue testID="add-device" disabled={state.loading || !state.settings} />
    <IconButton icon="settings-outline" label="ตั้งค่า" onPress={settings} blue testID="settings" disabled={state.loading || !state.settings} />
  </View>}>
    {state.loading ? <Card><ActivityIndicator color={colors.blue} /><Text style={styles.secondary}>กำลังอ่านข้อมูลในโทรศัพท์…</Text></Card> : null}
    {state.error ? <Card><Text style={styles.error}>บันทึก / อ่านข้อมูลไม่สำเร็จ: {state.error}</Text>
      <Button secondary onPress={() => { if (!state.settings) void controller.initialize(); else controller.dismissError(); }}>ลองใหม่ / ปิดข้อความ</Button></Card> : null}
    {!state.loading && !device ? <View style={{ paddingVertical: 56, gap: 18, alignItems: 'center' }}>
      <View style={{ width: 84, height: 84, borderRadius: 28, backgroundColor: colors.blueLight, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="home-outline" size={40} color={colors.blue} />
      </View>
      <Text style={styles.heading}>เริ่มต้นบ้านของคุณ</Text>
      <Text style={[styles.secondary, { textAlign: 'center' }]}>เพิ่มชุดทดลอง ESP32 เพื่อดูข้อมูล{'\n'}และควบคุมอุปกรณ์จากที่นี่</Text>
      <Button onPress={add} disabled={!state.settings}>เพิ่มอุปกรณ์</Button>
    </View> : null}
    {device && r ? <>
      <Card>
        <View style={styles.row}>
          <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.blueLight, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={profileIcon[device.iconKey]} size={26} color={colors.blue} />
          </View>
          <Pressable style={{ flex: 1, minHeight: 48, justifyContent: 'center' }} onPress={() => setSelect(true)} accessibilityRole="button"
            accessibilityLabel="เลือกอุปกรณ์">
            <Text style={styles.heading}>{device.name}</Text><Text style={styles.secondary}>{device.room || device.studentId}</Text>
          </Pressable>
          <IconButton icon="create-outline" label="แก้ไขอุปกรณ์" onPress={() => edit(device.id)} testID="edit-device" />
        </View>
      </Card>
      <View style={[styles.row, { gap: 8, flexWrap: 'wrap' }]}>
        <Pill text={brokerLabels[state.connection]} tone={state.connection === 'connected' ? 'green' : 'neutral'} />
        <Pill text={deviceLabels[online]} tone={online === 'online' ? 'green' : 'amber'} />
      </View>
      {state.connectionError ? <Text style={styles.error}>{state.connectionError}</Text> : null}
      <View style={[styles.row, { alignItems: 'stretch', gap: 12 }]}>
        {(['temp', 'hum'] as const).map(kind => <View key={kind} style={{ flex: 1 }}>
          <Card>
            <View style={styles.row}><Icon name={kind === 'temp' ? 'thermometer-outline' : 'water-outline'} color={colors.blue} size={20} />
              <Text style={[styles.label, { marginBottom: 0, fontSize: 13 }]}>{kind === 'temp' ? 'อุณหภูมิ' : 'ความชื้น'}</Text></View>
            <Text style={{ fontSize: 25, fontWeight: '700', color: colors.text, marginTop: 10 }}>
              {r.sensor?.valid ? `${kind === 'temp' ? r.sensor.temp?.toFixed(1) : r.sensor.hum?.toFixed(0)} ${kind === 'temp' ? '°C' : '%RH'}` : '—'}
            </Text>
            <Text style={[styles.caption, { marginTop: 6, color: online === 'online' && r.sensor?.valid ? colors.green : colors.secondary }]}>{sensorCaption}</Text>
            {r.sensor ? <Text style={styles.caption}>{time(r.sensor.receivedAt)}</Text> : null}
          </Card>
        </View>)}
      </View>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={styles.heading}>ควบคุมอุปกรณ์</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="ปิดทั้งหมด" testID="all-off"
          disabled={!controller.canSend(device.id, 1) || !controller.canSend(device.id, 2)}
          onPress={() => { void Promise.all([controller.send(device.id, 1, 'OFF'), controller.send(device.id, 2, 'OFF')]).catch(report); }}
          style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 }}>
          <Text style={{ color: controller.canSend(device.id, 1) && controller.canSend(device.id, 2) ? colors.blue : colors.secondary, fontSize: 13, fontWeight: '600' }}>ปิดทั้งหมด</Text>
        </Pressable>
      </View>
      {relay(1)}{relay(2)}
      {online !== 'online' ? <Text style={styles.caption}>ปุ่มสั่งงานจะพร้อมเมื่อได้รับข้อมูลสดจาก ESP32</Text> : null}
      <Card>
        <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 8 }]}>
          <Text style={styles.heading}>ประวัติล่าสุด</Text>
          <Pressable accessibilityRole="button" onPress={() => { void controller.refreshHistory().catch(report); setHistory(true); }}
            style={{ minHeight: 48, justifyContent: 'center' }} testID="history">
            <Text style={{ color: colors.blue, fontWeight: '600', fontSize: 13 }}>ดูประวัติ</Text>
          </Pressable>
        </View>
        {state.history.filter(h => h.kind !== 'sensor').slice(0, 3).map(item => <View key={item.id} style={{ marginBottom: 8 }}>
          <Text style={styles.body}>{item.title}</Text><Text style={styles.caption}>{time(item.at)} · {item.detail}</Text>
        </View>)}
        {!state.history.filter(h => h.kind !== 'sensor').length ? <Text style={styles.secondary}>ยังไม่มีรายการสั่งงาน</Text> : null}
      </Card>
      <Button secondary onPress={() => state.connection === 'connected' || state.connection === 'connecting'
        ? controller.disconnect() : controller.connect()} testID="connect">
        {state.connection === 'connected' || state.connection === 'connecting' ? 'ตัดการเชื่อมต่อ' : 'เชื่อมต่อใหม่'}
      </Button>
    </> : null}
    <View style={[styles.row, { justifyContent: 'center', paddingVertical: 8 }]}><Icon name="server-outline" size={18} />
      <Text style={styles.caption}>เก็บข้อมูลในโทรศัพท์ · ไม่ใช้ Cloud database</Text></View>
    <Sheet visible={select} title="เลือกอุปกรณ์" onClose={() => setSelect(false)}>
      {state.devices.map(d => <Button key={d.id} secondary onPress={() => { void controller.selectDevice(d.id).catch(report); setSelect(false); }}>
        {`${d.name} · ${d.room || d.studentId}`}
      </Button>)}
    </Sheet>
    <Sheet visible={history} title="ประวัติในโทรศัพท์" onClose={() => setHistory(false)}>
      <Text style={styles.secondary}>ข้อมูลที่ได้รับและคำสั่งของอุปกรณ์ที่เลือก · ดูได้แม้ไม่มีอินเทอร์เน็ต</Text>
      {!state.history.length ? <Text style={styles.secondary}>ยังไม่มีประวัติ</Text> : null}
      {state.history.map(item => <View key={item.id} style={{ paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Text style={styles.body}>{item.title}</Text><Text style={styles.caption}>{new Date(item.at).toLocaleString('th-TH')}</Text>
        <Text style={styles.secondary}>{item.detail}</Text>
      </View>)}
    </Sheet>
  </Screen>;
}
