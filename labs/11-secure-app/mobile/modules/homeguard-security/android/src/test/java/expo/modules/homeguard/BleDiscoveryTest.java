package expo.modules.homeguard;

import android.bluetooth.*;
import android.content.Context;
import com.espressif.provisioning.DeviceConnectionEvent;
import com.espressif.provisioning.ESPConstants;
import com.espressif.provisioning.transport.BLETransport;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.greenrobot.eventbus.EventBus;
import org.greenrobot.eventbus.Subscribe;
import org.junit.Before;
import org.junit.Test;
import org.mockito.ArgumentCaptor;
import static org.junit.Assert.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Regression: removing SDK Log.d must not remove a BLE read hidden in its argument. */
public class BleDiscoveryTest {
  private BluetoothGatt gatt;
  private BluetoothGattCallback callback;
  private final List<BluetoothGattDescriptor> descriptors = new ArrayList<>();
  private final List<BluetoothGattCharacteristic> characteristics = new ArrayList<>();

  @Before public void connect() {
    Context context=mock(Context.class);
    BluetoothDevice device=mock(BluetoothDevice.class);
    gatt=mock(BluetoothGatt.class);
    UUID serviceId=UUID.fromString("021a9004-0382-4aea-bff4-6b3f1c5adfb4");
    BluetoothGattService service=mock(BluetoothGattService.class);
    when(gatt.getService(serviceId)).thenReturn(service);
    when(gatt.readDescriptor(any())).thenReturn(true);
    when(gatt.writeCharacteristic(any(BluetoothGattCharacteristic.class))).thenReturn(true);
    String[] paths={"proto-ver","prov-session","hg-config"};
    for(int i=0;i<paths.length;i++) {
      BluetoothGattCharacteristic ch=mock(BluetoothGattCharacteristic.class);
      BluetoothGattDescriptor desc=mock(BluetoothGattDescriptor.class);
      UUID id=UUID.nameUUIDFromBytes(paths[i].getBytes(StandardCharsets.UTF_8));
      when(ch.getUuid()).thenReturn(id);
      when(ch.getDescriptors()).thenReturn(Collections.singletonList(desc));
      when(desc.getUuid()).thenReturn(UUID.fromString("00002901-0000-1000-8000-00805f9b34fb"));
      when(desc.getCharacteristic()).thenReturn(ch);
      when(desc.getValue()).thenReturn(paths[i].getBytes(StandardCharsets.UTF_8));
      when(service.getCharacteristic(id)).thenReturn(ch);
      descriptors.add(desc);characteristics.add(ch);
    }
    when(service.getCharacteristics()).thenReturn(characteristics);
    when(device.connectGatt(eq(context),eq(false),any(BluetoothGattCallback.class))).thenReturn(gatt);
    when(device.connectGatt(eq(context),eq(false),any(BluetoothGattCallback.class),eq(BluetoothDevice.TRANSPORT_LE))).thenReturn(gatt);
    BLETransport transport=new BLETransport(context);
    transport.connect(device,serviceId);
    ArgumentCaptor<BluetoothGattCallback> capture=ArgumentCaptor.forClass(BluetoothGattCallback.class);
    if(android.os.Build.VERSION.SDK_INT>=23) verify(device).connectGatt(eq(context),eq(false),capture.capture(),eq(BluetoothDevice.TRANSPORT_LE));
    else verify(device).connectGatt(eq(context),eq(false),capture.capture());
    callback=capture.getValue();
  }

  @Test public void discoveringServiceReadsEveryEndpointBeforeRequestingProtocolVersion() {
    callback.onServicesDiscovered(gatt,BluetoothGatt.GATT_SUCCESS);
    for(BluetoothGattDescriptor desc:descriptors) {
      verify(gatt).readDescriptor(desc);
      callback.onDescriptorRead(gatt,desc,BluetoothGatt.GATT_SUCCESS);
    }
    verify(characteristics.get(0)).setValue("ESP");
    verify(gatt).writeCharacteristic(characteristics.get(0));
    verify(gatt,never()).writeCharacteristic(characteristics.get(1));
    verify(gatt,never()).writeCharacteristic(characteristics.get(2));
  }

  public static class Events {
    Short last;
    @Subscribe public void event(DeviceConnectionEvent event) { last=event.getEventType(); }
  }
  @Test public void refusedDescriptorReadReportsFailureInsteadOfHanging() {
    when(gatt.readDescriptor(any())).thenReturn(false);
    Events events=new Events();EventBus.getDefault().register(events);
    try {
      callback.onServicesDiscovered(gatt,BluetoothGatt.GATT_SUCCESS);
      assertEquals(Short.valueOf(ESPConstants.EVENT_DEVICE_CONNECTION_FAILED),events.last);
      verify(gatt,never()).writeCharacteristic(any(BluetoothGattCharacteristic.class));
    } finally { EventBus.getDefault().unregister(events); }
  }
}
