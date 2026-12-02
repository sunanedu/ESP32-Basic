import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Icon, Pill } from '../components';
import { colors, pageContent, styles } from '../theme';
import { canControl, type Broker, type Device, type DeviceState } from './models';
import { security } from './native';
import homeArtwork from '../../assets/lab09-smarthome-card-ai.png';
import lampArtwork from '../../assets/lab09-light-card-ai.png';
import plugArtwork from '../../assets/lab09-plug-card-ai.png';
import temperatureArtwork from '../../assets/lab09-temperature-card-ai.png';
import humidityArtwork from '../../assets/lab09-humidity-card-ai.png';

const artwork = Image.resolveAssetSource(homeArtwork);
const artworkRatio = artwork?.width && artwork.height ? artwork.width / artwork.height : 1902 / 827;

export type RunAction = (action: () => Promise<unknown>) => Promise<void>;

export function DeviceStatus({ state }: { state?: DeviceState }) {
  const live = state?.authenticated && state.connected;
  const label = live ? state.candidate ? 'ทดสอบ Broker' : 'ยืนยันแล้ว' : state?.connected ? 'กำลังยืนยัน' : 'เซสชันล็อก';
  return <Pill text={label} tone={live && !state.candidate ? 'green' : 'neutral'} />;
}

export function DeviceRow({ device, broker, state, onPress, selected }: {
  device: Device; broker?: Broker; state?: DeviceState; onPress: () => void; selected?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={device.label} accessibilityState={{ selected }}
    onPress={onPress} style={({ pressed }) => [styles.card, styles.row, pressed && local.rowPressed]}>
    <View style={local.deviceIcon}><Icon name="hardware-chip-outline" color={colors.blue} /></View>
    <View style={local.deviceCopy}>
      <Text style={styles.heading} numberOfLines={2}>{device.label}</Text>
      <Text style={styles.caption} numberOfLines={1}>{broker?.label ?? 'Broker ไม่พร้อม'}</Text>
    </View>
    {state && <DeviceStatus state={state} />}
    <Icon name={selected ? 'checkmark-circle' : 'chevron-forward'} size={19} color={selected ? colors.blue : colors.secondary} />
  </Pressable>;
}

export function Dashboard({ device, state, broker, run, onDevices, onSettings }: {
  device: Device; state?: DeviceState; broker?: Broker; run: RunAction;
  onDevices?: () => void; onSettings: () => void;
}) {
  const [action, setAction] = useState<'open' | 'relay'>();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cardWidth = Math.min(width - insets.left - insets.right, pageContent.maxWidth) - 2 * (pageContent.paddingHorizontal + 1);
  const artworkMinHeight = cardWidth / artworkRatio;
  const live = state?.authenticated === true && state.connected;
  const canOpen = !live && !state?.connected && action === undefined;
  const ready = canControl(state) && action === undefined;
  const freshSensor = live && state.sensorValid && state.sensorAgeMs <= 30000;
  const pending = action === 'relay' || state?.pending;
  const opening = action === 'open' || (!live && state?.connected);
  const sessionError = state?.error;
  const errorMessage = sessionError === 'HANDSHAKE_TIMEOUT' ? 'ยังไม่ได้รับการยืนยันจากบอร์ด ลองเปิดเซสชันอีกครั้ง'
    : sessionError === 'COMMAND_TIMEOUT_UNKNOWN' ? 'ยังไม่ทราบผลคำสั่ง กำลังตรวจสถานะจากบอร์ด'
    : sessionError === 'UNLOCK_REQUIRED' || sessionError === 'APP_LOCKED' ? 'ยืนยันตัวตนเพื่อเปิดเซสชันใหม่'
    : sessionError ? 'การเชื่อมต่อขัดข้อง ตรวจสถานะบอร์ดและ Broker' : undefined;

  async function pressRelay(channel: 1 | 2, value: boolean | null) {
    if (!canOpen && (!ready || value === null)) return;
    setAction(canOpen ? 'open' : 'relay');
    try {
      if (canOpen) await run(() => security.connect(device.handle, false));
      else await run(() => security.setRelay(device.handle, channel, !value));
    } finally {
      setAction(undefined);
    }
  }

  return <>
    <View style={local.hero}>
      <Image source={homeArtwork} resizeMode="contain" style={[local.heroArtwork, { height: artworkMinHeight }]} accessible={false} />
      <View style={[local.heroBody, { minHeight: artworkMinHeight }]}>
        <View style={local.heroCopy}>
          <Text style={local.heroCaption}>ESP32-S3</Text>
          <Text style={local.heroTitle} numberOfLines={2}>{device.label}</Text>
          <Text style={local.heroCaption} numberOfLines={1}>{broker?.label ?? 'Broker ไม่พร้อม'}</Text>
          <View style={local.heroStatus}><DeviceStatus state={state} /></View>
        </View>
      </View>
      {onDevices && <Pressable accessibilityRole="button" accessibilityLabel="เลือกอุปกรณ์" onPress={onDevices} style={local.selector}>
        <Icon name="chevron-down" color={colors.blue} size={19} />
      </Pressable>}
    </View>
    {errorMessage && <Text style={styles.caption} accessibilityLiveRegion="polite">{errorMessage}</Text>}
    <View style={local.section}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={[styles.heading, local.deviceCopy]}>ควบคุมรีเลย์</Text>
        {(pending || opening) && <ActivityIndicator size="small" color={colors.blue} />}
        {(pending || opening) && <Text style={styles.caption} accessibilityLiveRegion="polite">{pending ? 'รอผลจากบอร์ด' : 'กำลังเปิดเซสชัน'}</Text>}
      </View>
      <View style={local.relayGrid}>
        {([1, 2] as const).map(channel => {
          const value = live && !state.candidate ? (channel === 1 ? state.relay1 : state.relay2) : null;
          const enabled = canOpen || (ready && value !== null);
          const on = value === true;
          const status = value === null ? canOpen ? 'แตะเพื่อยืนยัน' : 'รอสถานะ' : on ? 'เปิด' : 'ปิด';
          return <Pressable key={channel} accessibilityRole="button"
            accessibilityLabel={`รีเลย์ ${channel} ${status}`}
            accessibilityHint={ready && value !== null ? `แตะเพื่อ${on ? 'ปิด' : 'เปิด'}รีเลย์` : undefined}
            accessibilityState={{ disabled: !enabled, busy: Boolean(pending || opening) }}
            disabled={!enabled} onPress={() => { void pressRelay(channel, value); }}
            style={({ pressed }) => [local.relay, on && local.relayOn, pressed && local.rowPressed]}>
            <Image accessible={false} source={channel === 1 ? lampArtwork : plugArtwork} resizeMode="contain" style={local.relayArtwork} />
            <View style={[local.power, on && local.powerOn, value === null && local.powerLocked]}>
              <Icon name={value === null ? 'lock-closed-outline' : 'power'} size={22}
                color={on ? '#FFFFFF' : canOpen ? colors.blue : colors.secondary} />
            </View>
            <View>
              <Text style={local.relayTitle}>รีเลย์ {channel}</Text>
              <Text style={[styles.caption, (on || canOpen) && local.activeLabel]}>{status}</Text>
            </View>
          </Pressable>;
        })}
      </View>
      {device.pendingBroker && <View style={[styles.row, local.migration]}>
        <View style={local.deviceCopy}><Text style={styles.body}>รอยืนยันการย้าย Broker</Text></View>
        <Pressable accessibilityRole="button" onPress={onSettings} style={local.migrationLink}>
          <Text style={local.activeLabel}>จัดการ</Text><Icon name="chevron-forward" color={colors.blue} size={16} />
        </Pressable>
      </View>}
    </View>
    <View style={local.section}>
      <Text accessibilityRole="header" style={styles.heading}>สภาพแวดล้อม</Text>
      <View style={local.relayGrid}>
        <Reading label="อุณหภูมิ" artwork={temperatureArtwork} value={freshSensor ? state.temperature : null} unit="°C" />
        <Reading label="ความชื้น" artwork={humidityArtwork} value={freshSensor ? state.humidity : null} unit="%" />
      </View>
    </View>
  </>;
}

function Reading({ label, artwork, value, unit }: { label: string; artwork: ImageSourcePropType; value: number | null; unit: string }) {
  return <View style={local.reading}>
    <Image accessible={false} source={artwork} resizeMode="contain" style={local.readingArtwork} />
    <Text style={styles.caption}>{label}</Text>
    <Text style={local.readingValue}>{value === null ? '—' : `${value.toFixed(1)} ${unit}`}</Text>
  </View>;
}

export function EmptyDevices({ onAdd }: { onAdd: () => void }) {
  return <Card><View style={local.section}>
    <View style={local.deviceIcon}><Icon name="hardware-chip-outline" color={colors.blue} /></View>
    <Text style={styles.heading}>ยังไม่มีอุปกรณ์</Text>
    <Text style={styles.body}>เพิ่ม ESP32-S3 เพื่อเริ่มดูสถานะและควบคุมรีเลย์</Text>
    <Button onPress={onAdd}>เพิ่มอุปกรณ์</Button>
  </View></Card>;
}

const local = StyleSheet.create({
  hero: { backgroundColor: '#FCFCFE', borderRadius: 22, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  heroArtwork: { position: 'absolute', top: 0, left: 0, width: '100%' },
  heroBody: { paddingHorizontal: 16, paddingVertical: 14, justifyContent: 'center' },
  heroCopy: { width: '58%', gap: 2 },
  heroTitle: { color: colors.text, fontSize: 21, lineHeight: 27, fontWeight: '700' },
  heroCaption: { color: colors.secondary, fontSize: 12, lineHeight: 18 },
  heroStatus: { alignSelf: 'flex-start', marginTop: 5 },
  selector: { position: 'absolute', right: 10, bottom: 10, minWidth: 44, minHeight: 44, borderRadius: 22,
    backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' },
  section: { gap: 10 },
  relayGrid: { flexDirection: 'row', gap: 12 },
  relay: { flex: 1, minWidth: 0, gap: 13, minHeight: 121, borderRadius: 16, borderWidth: 1,
    borderColor: colors.border, padding: 13, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  relayArtwork: { position: 'absolute', width: 85, height: 85, right: 3, top: 2, opacity: 0.82 },
  relayOn: { backgroundColor: colors.blueLight, borderColor: colors.blueBorder },
  power: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  powerOn: { backgroundColor: colors.blue },
  powerLocked: { backgroundColor: colors.blueLight },
  relayTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  activeLabel: { color: colors.blue, fontWeight: '700' },
  reading: { flex: 1, minWidth: 0, minHeight: 81, padding: 12, paddingRight: 49, gap: 4, justifyContent: 'center',
    borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  readingArtwork: { position: 'absolute', right: 4, width: 56, height: 65, opacity: 0.86 },
  readingValue: { color: colors.text, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  deviceIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.blueLight, alignItems: 'center', justifyContent: 'center' },
  deviceCopy: { flex: 1, minWidth: 0 },
  rowPressed: { backgroundColor: '#DBE9FF' },
  migration: { justifyContent: 'space-between', borderWidth: 1, borderColor: '#F2DFC0', borderRadius: 12, backgroundColor: '#FFFBEB', paddingHorizontal: 12 },
  migrationLink: { minHeight: 46, gap: 4, flexDirection: 'row', alignItems: 'center' },
});
