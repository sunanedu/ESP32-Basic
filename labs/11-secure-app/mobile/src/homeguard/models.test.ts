/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canControl, publicHeader, validatePair, validUuid, type Broker, type PairRequest, type DeviceState } from './models.ts';
const id = '00112233-4455-4677-8899-aabbccddeeff';
const broker: Broker = { id, label: 'Lab', host: 'broker.emqx.io', port: 8883, path: '/mqtt', mode: 'public-lab', transport: 'tls', hasCredentials: false };
const pair: PairRequest = { transport: 'softap', deviceId: id, label: 'My home', address: '', service: '', apSsid: 'HG_TEST', apPassword: 'local-ap-password', srpUsername: 'device-owner', srpPassword: 'long-device-credential', wifiSsid: 'test-network', wifiPassword: '', brokerId: id, deviceUsername: '', devicePassword: '' };
const state: DeviceState = { handle: id, connected: true, authenticated: true, relay1: null, relay2: null, temperature: null, humidity: null, sensorValid: false, sensorAgeMs: 0, pending: false, candidate: false, error: '' };
describe('security UI boundaries', () => {
  it('does not treat broker connected as authenticated', () => {
    assert.equal(canControl(), false);
    assert.equal(canControl({ ...state, authenticated: false }), false);
    assert.equal(canControl({ ...state, pending: true }), false);
    assert.equal(canControl({ ...state, candidate: true }), false);
    assert.equal(canControl(state), true);
  });
  it('requires device identity and a full credential instead of a short PIN', () => {
    assert.equal(validUuid(id), true); assert.equal(validUuid('home/1234'), false);
    assert.equal(validatePair(pair), null);
    assert.notEqual(validatePair({ ...pair, srpPassword: '123456' }), null);
    assert.notEqual(validatePair({ ...pair, deviceId: 'abc' }), null);
    assert.notEqual(validatePair({ ...pair, transport: 'ble' }), null);
  });
  it('exports only public config and rejects header injection', () => {
    const text = publicHeader({ deviceId: id }, broker);
    assert.ok(text.includes('broker.emqx.io')); assert.ok(text.includes('HOMEGUARD_OLED_SDA 8'));
    assert.doesNotMatch(text, /root_key|WIFI_PASSWORD|MQTT_PASSWORD|srpPassword/i);
    assert.throws(() => publicHeader({ deviceId: id }, { ...broker, host: 'x"\n#define EVIL 1' }));
  });
});
