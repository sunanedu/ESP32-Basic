import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { security } from './native';
import { addEvent, cachePublicDevices, loadEvents } from './database';
import type { Broker, Device, DeviceState, PublicEvent } from './models';

export function useHomeGuard() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [brokers, setBrokers] = useState<Broker[]>([]);
  const [states, setStates] = useState<Record<string, DeviceState>>({});
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const refresh = useCallback(async () => {
    const [nextDevices, nextBrokers] = await Promise.all([security.listDevices(), security.listBrokers()]);
    setDevices(nextDevices); setBrokers(nextBrokers);
    await cachePublicDevices(nextDevices);
    setEvents(await loadEvents());
  }, []);
  useEffect(() => {
    void refresh().catch(setLoadError).finally(() => setLoaded(true));
    const state = security.addListener('onState', value => {
      setStates(previous => ({ ...previous, [value.handle]: value }));
    });
    const diagnostic = security.addListener('onDiagnostic', value => {
      const event = { ...value, time: Date.now() };
      setEvents(previous => [event, ...previous].slice(0, 30));
      void addEvent(event).catch(() => undefined);
      if (value.code === 'BROKER_COMMITTED' || value.code === 'BROKER_ROLLED_BACK') void refresh().catch(setLoadError);
    });
    const app = AppState.addEventListener('change', value => {
      if (value !== 'active') {
        setStates({});
        void security.disconnectAll().catch(() => undefined);
      }
    });
    return () => { state.remove(); diagnostic.remove(); app.remove(); void security.disconnectAll().catch(() => undefined); };
  }, [refresh]);
  return { devices, brokers, states, events, loaded, loadError, refresh };
}
