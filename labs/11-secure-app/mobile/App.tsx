import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Button, Card, Icon, Screen, type IconName } from './src/components';
import { colors, styles } from './src/theme';
import { useHomeGuard } from './src/homeguard/useHomeGuard';
import { Dashboard, DeviceRow, EmptyDevices } from './src/homeguard/Dashboard';
import { BrokerScreen } from './src/homeguard/BrokerScreen';
import { PairScreen } from './src/homeguard/PairScreen';
import { ActivityLog, DeviceSettings, SecuritySettings, SettingsMenu } from './src/homeguard/Settings';
import { security } from './src/homeguard/native';
import { errorText, type Device } from './src/homeguard/models';
import appConfig from './app.json';

const tabs = [
  { page: 'home', label: 'หน้าหลัก', icon: 'home-outline' },
  { page: 'devices', label: 'อุปกรณ์', icon: 'hardware-chip-outline' },
  { page: 'pair', label: 'เพิ่ม', icon: 'add' },
  { page: 'activity', label: 'ประวัติ', icon: 'time-outline' },
  { page: 'settings', label: 'ตั้งค่า', icon: 'settings-outline' },
] as const satisfies readonly { page: string; label: string; icon: IconName }[];
type Tab = typeof tabs[number]['page'];
type Route =
  | { page: Exclude<Tab, 'pair'> | 'brokers' | 'security' | 'manage' }
  | { page: 'device'; handle: string }
  | { page: 'pair'; migrationHandle?: string };

const titles: Record<Exclude<Route['page'], 'pair'>, string> = {
  home: 'S3 HomeGuard', devices: 'อุปกรณ์', activity: 'ประวัติ', settings: 'ตั้งค่า',
  brokers: 'MQTT Broker', security: 'ความปลอดภัย', manage: 'จัดการอุปกรณ์', device: 'ตั้งค่าอุปกรณ์',
};
const appVersion = appConfig.expo.version;

function parentRoute(route: Route): Route | undefined {
  switch (route.page) {
    case 'pair': return route.migrationHandle ? { page: 'device', handle: route.migrationHandle } : { page: 'home' };
    case 'device': return { page: 'manage' };
    case 'manage':
    case 'brokers':
    case 'security': return { page: 'settings' };
    default: return route.page === 'home' ? undefined : { page: 'home' };
  }
}

function BottomBar({ active, onSelect }: { active: Tab; onSelect: (tab: Tab) => void }) {
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={ui.bottom}>
    <View style={ui.tabs}>
      {tabs.map(({ page, label, icon }) => {
        const center = page === 'pair';
        const selected = active === page;
        return <Pressable key={page} onPress={() => onSelect(page)} accessibilityRole="tab"
          accessibilityLabel={center ? 'เพิ่มอุปกรณ์' : label} accessibilityState={{ selected }}
          style={[ui.tab, center && ui.centerTab]}>
          {({ pressed }) => <>
            <View style={center ? [ui.add, (selected || pressed) && ui.addSelected] : ui.tabIcon}>
              <Icon name={icon} size={20} color={center ? '#FFFFFF' : selected || pressed ? colors.blue : colors.secondary} />
            </View>
            {!center && <Text numberOfLines={1} style={[ui.tabLabel, (selected || pressed) && ui.tabLabelSelected]}>{label}</Text>}
          </>}
        </Pressable>;
      })}
    </View>
  </SafeAreaView>;
}

export default function App() {
  const [fonts] = useFonts({ ...Ionicons.font, ...MaterialCommunityIcons.font });
  if (!fonts) return <View style={ui.splash}><ActivityIndicator color={colors.blue} /></View>;
  return <SafeAreaProvider><HomeGuard /></SafeAreaProvider>;
}

function HomeGuard() {
  const app = useHomeGuard();
  const [route, setRoute] = useState<Route>({ page: 'home' });
  const [selectedHandle, setSelectedHandle] = useState<string>();
  const selected = app.devices.find(device => device.handle === selectedHandle) ?? app.devices[0];
  const currentHandle = route.page === 'device' ? route.handle : route.page === 'pair' ? route.migrationHandle : undefined;
  const current = app.devices.find(device => device.handle === currentHandle);
  const parent = parentRoute(route);
  const activeTab = tabs.find(tab => tab.page === route.page)?.page ?? 'settings';
  const brokerFor = (device: Device) => app.brokers.find(broker => broker.id === device.brokerId);

  useEffect(() => {
    const next = parentRoute(route);
    if (!next) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setRoute(next); return true; });
    return () => back.remove();
  }, [route]);

  async function run(action: () => Promise<unknown>) {
    try { await action(); } catch (error) { Alert.alert('ตรวจการเชื่อมต่อ', errorText(error)); }
  }

  function selectTab(page: Tab) {
    if (page === 'pair') {
      if (route.page !== 'pair' || route.migrationHandle) setRoute({ page: 'pair' });
    } else if (route.page !== page) {
      setRoute({ page });
    }
  }

  function forget(device: Device) {
    Alert.alert('ลบอุปกรณ์จากโทรศัพท์', device.label + ' · หากต้องการยกเลิกสิทธิ์เจ้าของ ให้ล้างเจ้าของที่บอร์ดด้วย', [
      { text: 'ยกเลิก', style: 'cancel' },
      { text: 'ลบในโทรศัพท์', style: 'destructive', onPress: () => { void run(async () => {
        await security.forgetDevice(device.handle);
        await app.refresh();
        setRoute(previous => previous.page === 'device' && previous.handle === device.handle ? { page: 'manage' } : previous);
      }); } },
    ]);
  }

  function renderDeviceList(manage: boolean) {
    if (!app.loaded || app.loadError !== null) return null;
    if (app.devices.length === 0) return <EmptyDevices onAdd={() => selectTab('pair')} />;
    return app.devices.map(device => <DeviceRow key={device.handle} device={device} broker={brokerFor(device)}
      selected={manage ? undefined : selected?.handle === device.handle} state={manage ? undefined : app.states[device.handle]}
      onPress={() => {
        if (manage) setRoute({ page: 'device', handle: device.handle });
        else { setSelectedHandle(device.handle); setRoute({ page: 'home' }); }
      }} />);
  }

  function screenContent() {
    switch (route.page) {
      case 'home': return selected ? <Dashboard key={selected.handle} device={selected} broker={brokerFor(selected)}
        state={app.states[selected.handle]} run={run} onDevices={app.devices.length > 1 ? () => selectTab('devices') : undefined}
        onSettings={() => setRoute({ page: 'device', handle: selected.handle })} />
        : app.loaded && app.loadError === null ? <EmptyDevices onAdd={() => selectTab('pair')} /> : null;
      case 'devices': return renderDeviceList(false);
      case 'activity': return <ActivityLog events={app.events} run={run} version={appVersion} />;
      case 'settings': return <SettingsMenu onOpen={page => setRoute({ page })} version={appVersion} />;
      case 'brokers': return <BrokerScreen brokers={app.brokers} refresh={app.refresh} />;
      case 'security': return <SecuritySettings device={selected} broker={(selected && brokerFor(selected)) ?? app.brokers[0]} run={run} />;
      case 'manage': return renderDeviceList(true);
      case 'device': return current ? <DeviceSettings device={current} broker={brokerFor(current)} state={app.states[current.handle]}
        run={run} onMigrate={() => setRoute({ page: 'pair', migrationHandle: current.handle })} onForget={() => forget(current)} />
        : <Text style={styles.secondary}>ไม่พบอุปกรณ์ในโทรศัพท์</Text>;
    }
  }

  return <View style={styles.page}>
    {route.page === 'pair'
      ? <PairScreen key={route.migrationHandle ?? 'new'} brokers={app.brokers} existing={current}
          onBack={parent ? () => setRoute(parent) : undefined}
          onDone={async handle => {
            await app.refresh();
            if (route.migrationHandle) setRoute({ page: 'device', handle: route.migrationHandle });
            else { setSelectedHandle(handle); setRoute({ page: 'home' }); }
          }} />
      : <Screen key={route.page} title={route.page === 'device' ? current?.label ?? titles.device : titles[route.page]}
          subtitle={route.page === 'home' ? 'Smart Home · Lab 09' : undefined}
          onBack={activeTab !== route.page && parent ? () => setRoute(parent) : undefined}
          actions={route.page === 'home' ? <View style={ui.appIcon}><Icon name="shield-checkmark" color={colors.blue} size={25} /></View> : undefined}>
          {!app.loaded && <ActivityIndicator color={colors.blue} />}
          {app.loadError !== null && <Card><Text style={styles.body}>{errorText(app.loadError)}</Text>
            <Button secondary onPress={() => { void run(app.refresh); }}>ลองโหลดอีกครั้ง</Button></Card>}
          {screenContent()}
        </Screen>}
    <BottomBar active={route.page === 'pair' && route.migrationHandle ? 'settings' : activeTab} onSelect={selectTab} />
  </View>;
}

const ui = StyleSheet.create({
  splash: { flex: 1, justifyContent: 'center', backgroundColor: colors.background },
  appIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blueLight },
  bottom: { backgroundColor: '#FFFFFF', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  tabs: { flexDirection: 'row', alignItems: 'stretch', height: 78, paddingHorizontal: 24 },
  tab: { flex: 1, paddingTop: 12, alignItems: 'center' },
  centerTab: { paddingTop: 7 },
  tabIcon: { width: 30, height: 22, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { marginTop: 5, fontSize: 10.5, fontWeight: '600', color: colors.secondary, textAlign: 'center' },
  tabLabelSelected: { color: colors.blue },
  add: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue },
  addSelected: { backgroundColor: colors.bluePressed },
});
