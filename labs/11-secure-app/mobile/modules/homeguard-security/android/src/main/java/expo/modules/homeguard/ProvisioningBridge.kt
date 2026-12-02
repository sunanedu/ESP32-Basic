package expo.modules.homeguard

import android.Manifest
import android.bluetooth.BluetoothManager
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.espressif.provisioning.*
import com.espressif.provisioning.listeners.ResponseListener
import com.google.gson.JsonObject
import org.greenrobot.eventbus.EventBus
import org.greenrobot.eventbus.Subscribe
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** SDK core is pinned, stripped of credential logs and restricted to Security2 patch1. */
class ProvisioningBridge(private val context: Context, private val emit: (String,Map<String,Any?>)->Unit) {
  private val handler = Handler(Looper.getMainLooper())
  private var device: ESPDevice? = null
  private var request: JsonObject? = null
  private var connected: ((ESPDevice)->Unit)? = null
  private var failure: ((Exception)->Unit)? = null
  private var scanCallback: ScanCallback? = null
  private var handshaking = false
  @Volatile private var foreground = true
  @Volatile private var waitingForNetworkDialog = false
  private var readyDevice: ESPDevice? = null
  private var operation = 0
  private var failures = 0
  private var cooldownUntil = 0L
  init { EventBus.getDefault().register(this) }

  fun scan() {
    stopScan()
    val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
    require(manager.adapter?.isEnabled == true) { "BLUETOOTH_OFF" }
    val scanner = manager.adapter.bluetoothLeScanner ?: error("BLUETOOTH_OFF")
    val found = HashSet<String>()
    val callback = object: ScanCallback() {
      override fun onScanResult(type:Int,result:ScanResult) {
        val name = result.scanRecord?.deviceName ?: result.device.name ?: return
        if(!(name.startsWith("HG_") || name.startsWith("PROV_"))) return
        if(!found.add(result.device.address)) return
        emit("onProvision",mapOf("stage" to "found","name" to name,"address" to result.device.address,
          "service" to (result.scanRecord?.serviceUuids?.firstOrNull()?.toString() ?: ""),"rssi" to result.rssi))
      }
      override fun onScanFailed(code:Int) { emit("onProvision",mapOf("stage" to "error","code" to "SCAN_FAILED")) }
    }
    scanCallback = callback
    scanner.startScan(callback)
    handler.postDelayed({ if(scanCallback === callback) { stopScan(); emit("onProvision",mapOf("stage" to "scan_complete")) } },10000)
  }
  fun stopScan() {
    val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
    try { scanCallback?.let { manager.adapter?.bluetoothLeScanner?.stopScan(it) } } catch(_:Exception) { }
    scanCallback = null
  }
  fun open(req: JsonObject, onReady: (ESPDevice)->Unit, onFailure: (Exception)->Unit) {
    require(SystemClock.elapsedRealtime() >= cooldownUntil) { "PAIRING_COOLDOWN" }
    require(device == null) { "PAIRING_BUSY" }
    val password = SecureCodec.string(req,"srpPassword")
    require(password.length in 16..128 && SecureCodec.string(req,"srpUsername").length in 1..64) { "SRP_CREDENTIAL_REQUIRED" }
    SecureCodec.uuidBytes(SecureCodec.string(req,"deviceId"))
    val transport = SecureCodec.string(req,"transport")
    require(transport in listOf("ble","softap"))
    stopScan(); operation++; handshaking=false; readyDevice=null
    waitingForNetworkDialog=transport=="softap"
    val token = operation
    connected = onReady; failure = onFailure; request = req
    val dev = ESPDevice(context, if(transport=="ble") ESPConstants.TransportType.TRANSPORT_BLE else ESPConstants.TransportType.TRANSPORT_SOFTAP,
      ESPConstants.SecurityType.SECURITY_2)
    dev.userName = req["srpUsername"].asString
    dev.proofOfPossession = password
    device = dev
    emit("onProvision",mapOf("stage" to "connecting"))
    handler.post {
      try {
        if(transport=="ble") {
          val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
          val service = SecureCodec.string(req,"service"); UUID.fromString(service)
          dev.connectBLEDevice(manager.adapter.getRemoteDevice(SecureCodec.string(req,"address")),service)
        } else {
          val apPassword = SecureCodec.string(req,"apPassword")
          require(apPassword.length in 8..63) { "AP_PASSWORD_REQUIRED" }
          dev.connectWiFiDevice(SecureCodec.string(req,"apSsid"),apPassword)
        }
      } catch(e:Exception) { fail(e) }
    }
    handler.postDelayed({ if(operation==token && device!=null) fail(IllegalStateException("PAIRING_TIMEOUT")) },120000)
    if(transport=="ble") handler.postDelayed({
      if(operation==token && device!=null && !handshaking) fail(IllegalStateException("BLE_DISCOVERY_TIMEOUT"))
    },20000)
  }
  /** Android's Wi-Fi picker pauses MainActivity. Keep only that pending local connection;
   * never start SRP or transfer keys until the HomeGuard activity has resumed. */
  fun pauseForSystemDialog(): Boolean { foreground=false; return waitingForNetworkDialog }
  fun resumeAfterSystemDialog() { foreground=true; handler.post { readyDevice?.let { beginHandshake(it) } } }
  @Subscribe fun onDeviceEvent(event: DeviceConnectionEvent) {
    handler.post { handleDeviceEvent(event) }
  }
  private fun handleDeviceEvent(event: DeviceConnectionEvent) {
    val dev = device ?: return
    if(event.eventType == ESPConstants.EVENT_DEVICE_CONNECTED) {
      waitingForNetworkDialog=false;readyDevice=dev;beginHandshake(dev)
    } else if(event.eventType == ESPConstants.EVENT_DEVICE_CONNECTION_FAILED || event.eventType == ESPConstants.EVENT_DEVICE_DISCONNECTED) {
      fail(IllegalStateException("LOCAL_CONNECTION_LOST"))
    }
  }
  private fun beginHandshake(dev: ESPDevice) {
      if(!foreground || device !== dev) return
      if(handshaking) return
      handshaking=true
      try {
        val info = SecureCodec.parse(dev.versionInfo.toByteArray()).getAsJsonObject("prov")
        require(info["sec_ver"].asInt == 2 && info["sec_patch_ver"].asInt == 1) { "SECURITY2_PATCH1_REQUIRED" }
        emit("onProvision",mapOf("stage" to "handshake"))
        dev.initSession(object: ResponseListener {
          override fun onSuccess(data:ByteArray?) {
            if(device !== dev) return
            // Check identity over the authenticated channel before sending any key/config.
            exchange(JsonObject().apply { addProperty("op","identity") }, { identity ->
              try {
                require(SecureCodec.string(identity,"device_id") == request?.get("deviceId")?.asString) { "DEVICE_ID_MISMATCH" }
                failures = 0
                emit("onProvision",mapOf("stage" to "authenticated"))
                connected?.invoke(dev)
              } catch(e:Exception) { fail(e) }
            }, { fail(it) })
          }
          override fun onFailure(e:Exception) { fail(e) }
        })
      } catch(e:Exception) { fail(e) }
  }
  fun exchange(body: JsonObject, ok:(JsonObject)->Unit, bad:(Exception)->Unit) {
    val dev = device ?: return bad(IllegalStateException("PAIRING_NOT_OPEN"))
    val bytes = body.toString().toByteArray()
    require(bytes.size <= 8192)
    dev.sendDataToCustomEndPoint("hg-config",bytes,object:ResponseListener {
      override fun onSuccess(data:ByteArray?) {
        bytes.fill(0)
        if(device !== dev) return
        try { require(data != null); ok(SecureCodec.parse(data,8192)) } catch(e:Exception) { bad(e) }
      }
      override fun onFailure(e:Exception) { bytes.fill(0); if(device === dev) bad(e) }
    })
  }
  /** Chunking keeps config below the negotiated BLE attribute size; every chunk is Security2 encrypted. */
  fun sendBundle(body: JsonObject, root: ByteArray, done:(String)->Unit, bad:(Exception)->Unit) {
    val tx = SecureCodec.string(body,"tx")
    val id = SecureCodec.string(body,"device_id")
    val raw = body.toString().toByteArray(); require(raw.size <= 16000)
    var offset = 0; var index = 0
    fun abort(e:Exception) { raw.fill(0); bad(e) }
    fun next() {
      if(offset >= raw.size) {
        exchange(JsonObject().apply { addProperty("op","finish"); addProperty("tx",tx) }, { reply ->
          try {
            require(SecureCodec.string(reply,"status") == "stored")
            val mac = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(root,"HmacSHA256")) }
            val expected = mac.doFinal("homeguard/provision/v1|$tx|$id".toByteArray())
            require(java.security.MessageDigest.isEqual(expected,SecureCodec.from64(SecureCodec.string(reply,"proof"),32)))
            raw.fill(0); done(tx)
          } catch(e:Exception) { abort(e) }
        },::abort)
        return
      }
      val end = minOf(offset+64,raw.size)
      val chunk = JsonObject().apply { addProperty("op","chunk"); addProperty("tx",tx); addProperty("index",index)
        addProperty("data",SecureCodec.b64(raw.copyOfRange(offset,end))) }
      exchange(chunk,{ reply ->
        try { require(reply["index"].asInt==index); offset=end; index++; next() } catch(e:Exception) { abort(e) }
      },::abort)
    }
    exchange(JsonObject().apply { addProperty("op","begin"); addProperty("tx",tx); addProperty("length",raw.size) },
      { reply -> try { require(SecureCodec.string(reply,"status")=="ready"); next() } catch(e:Exception) { abort(e) } },::abort)
  }
  private fun fail(e:Exception) {
    val callback = failure; failure = null
    failures++; if(failures>=3) cooldownUntil = SystemClock.elapsedRealtime()+30000
    close(); callback?.invoke(e)
  }
  fun close() {
    operation++; connected=null; request=null; failure=null; readyDevice=null; waitingForNetworkDialog=false
    val dev=device; device=null
    handler.post { try { dev?.disconnectDevice() } catch(_:Exception) { } }
    stopScan()
  }
  fun destroy() { close(); EventBus.getDefault().unregister(this) }
}
