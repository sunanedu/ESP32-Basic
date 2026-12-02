import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useFonts } from 'expo-font';
import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import { Repository } from './src/database/repository';
import { HomeController } from './src/services/home-controller';
import { MqttTransport } from './src/services/mqtt-transport';
import { HomeProvider } from './src/context';
import { Dashboard } from './src/screens/Dashboard';
import { DeviceForm } from './src/screens/DeviceForm';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { colors, styles } from './src/theme';

type Route = { screen: 'dashboard' } | { screen: 'add' } | { screen: 'edit'; id: string } | { screen: 'settings' };

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ ...Ionicons.font, ...MaterialCommunityIcons.font });
  const [controller, setController] = useState<HomeController | null>(null);
  const [startupError, setStartupError] = useState('');
  const [route, setRoute] = useState<Route>({ screen: 'dashboard' });
  useEffect(() => {
    let mounted = true;
    let home: HomeController | undefined;
    const initialize = async () => {
      const db = await SQLite.openDatabaseAsync('esp32lab.db');
      home = new HomeController(new Repository(db, () => Crypto.randomUUID()),
        s => new MqttTransport(s), () => Crypto.randomUUID());
      if (!mounted) { home.dispose(); return; }
      setController(home);
      await home.initialize();
    };
    void initialize().catch(error => { if (mounted) setStartupError(String(error.message)); });
    const subscription = AppState.addEventListener('change', state => home?.setActive(state === 'active'));
    return () => { mounted = false; subscription.remove(); home?.dispose(); };
  }, []);
  const done = () => setRoute({ screen: 'dashboard' });
  const ready = controller && fontsLoaded;
  return <SafeAreaProvider>
    <StatusBar style="dark" />
    {ready ? <HomeProvider value={controller}>
      {route.screen === 'dashboard' ? <Dashboard add={() => setRoute({ screen: 'add' })}
        edit={id => setRoute({ screen: 'edit', id })} settings={() => setRoute({ screen: 'settings' })} />
        : route.screen === 'settings' ? <SettingsScreen done={done} />
          : <DeviceForm key={route.screen === 'edit' ? route.id : 'add'} id={route.screen === 'edit' ? route.id : undefined} done={done} />}
    </HomeProvider> : <View style={[styles.page, { alignItems: 'center', justifyContent: 'center', gap: 16 }]}>
      <ActivityIndicator color={colors.blue} />
      <Text style={styles.body}>{startupError || fontError?.message || 'กำลังเปิด Smart Home…'}</Text>
    </View>}
  </SafeAreaProvider>;
}
