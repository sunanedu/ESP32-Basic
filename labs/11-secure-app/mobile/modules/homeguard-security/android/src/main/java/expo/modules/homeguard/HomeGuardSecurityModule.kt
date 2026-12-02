package expo.modules.homeguard

import android.app.KeyguardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.view.WindowManager
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.google.gson.JsonObject
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID
import java.util.concurrent.CompletableFuture

class HomeGuardSecurityModule:Module() {
  private val context get()=appContext.reactContext ?: error("NO_CONTEXT")
  private val vault by lazy { KeyVault(context) }
  private val engine by lazy { HomeGuardRuntime(vault) { name,data -> sendEvent(name,data) } }
  private val local by lazy { ProvisioningBridge(context) { name,data -> sendEvent(name,data) } }
  private var pairing:CompletableFuture<Map<String,Any?>>?=null
  private val handler=Handler(Looper.getMainLooper())
  override fun definition()=ModuleDefinition {
    Name("HomeGuardSecurity")
    Events("onState","onProvision","onDiagnostic")
    AsyncFunction("listBrokers") { promise:Promise -> answer(promise) { engine.listBrokers() } }
    AsyncFunction("probeBroker") { id:String,promise:Promise -> engine.submit { engine.probeBroker(id) }
      .thenCompose { it }.whenComplete { result,error -> if(error==null) promise.resolve(result) else reject(promise,error) }
    }
    AsyncFunction("saveBroker") { raw:String,promise:Promise -> answer(promise) { engine.saveBroker(raw) } }
    AsyncFunction("listDevices") { promise:Promise -> answer(promise) { vault.devices() } }
    AsyncFunction("scanBle") { promise:Promise -> try { local.scan(); promise.resolve(true) } catch(e:Exception) { reject(promise,e) } }
    AsyncFunction("cancelPairing") {
      local.close(); pairing?.completeExceptionally(IllegalStateException("PAIRING_CANCELLED")); pairing=null
    }
    AsyncFunction("connect") { handle:String,candidate:Boolean,promise:Promise ->
      authorize(promise) { answer(promise) { engine.authorize(); engine.connect(handle,candidate); true } }
    }
    AsyncFunction("disconnectAll") { promise:Promise -> answer(promise) { engine.background(); true } }
    AsyncFunction("setRelay") { handle:String,channel:Int,value:Boolean,promise:Promise ->
      answer(promise) { engine.relay(handle,channel,value); true }
    }
    AsyncFunction("commitBroker") { handle:String,promise:Promise -> answer(promise) { engine.commitBroker(handle); true } }
    AsyncFunction("rollbackBroker") { handle:String,promise:Promise -> answer(promise) { engine.rollbackBroker(handle); true } }
    AsyncFunction("forgetDevice") { handle:String,promise:Promise -> answer(promise) { engine.forget(handle); true } }
    AsyncFunction("renameDevice") { handle:String,label:String,promise:Promise -> answer(promise) {
      require(label.length in 1..60); val obj=vault.load(handle); obj.addProperty("label",label); vault.save(handle,obj); true
    } }
    AsyncFunction("deleteBroker") { handle:String,promise:Promise -> answer(promise) {
      require(vault.devices().none { it["brokerId"]==handle || it["pendingBroker"]==true }) { "BROKER_IN_USE" }
      vault.forget(handle); true
    } }
    AsyncFunction("provision") { raw:String,promise:Promise -> authorize(promise) { provision(raw,promise) } }
    AsyncFunction("secretScreen") { enabled:Boolean -> handler.post {
      appContext.currentActivity?.window?.let { if(enabled) it.addFlags(WindowManager.LayoutParams.FLAG_SECURE) else it.clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }
    } }
    AsyncFunction("selfTest") { promise:Promise -> answer(promise) { selfTest() } }
    OnActivityEntersForeground { local.resumeAfterSystemDialog() }
    OnActivityEntersBackground {
      engine.lockNow()
      engine.submit { engine.background() }
      if(!local.pauseForSystemDialog()) {
        local.close()
        pairing?.completeExceptionally(IllegalStateException("APP_LOCKED")); pairing=null
      }
    }
    OnDestroy { local.destroy(); engine.submit { engine.destroy() } }
  }
  private fun <T> answer(promise:Promise,block:()->T) {
    engine.submit(block).whenComplete { result,error -> if(error==null) promise.resolve(result) else reject(promise,error) }
  }
  private fun reject(promise:Promise,error:Throwable) {
    val text=error.cause?.message ?: error.message ?: "OPERATION_FAILED"
    val code=if(text.matches(Regex("[A-Z][A-Z0-9_]{1,63}"))) text else "SECURE_OPERATION_FAILED"
    android.util.Log.w("HomeGuardStatus",code) // เฉพาะรหัส allowlist ไม่มี exception message / payload / key
    if(code=="SECURE_OPERATION_FAILED") {
      val cause=error.cause ?: error
      android.util.Log.w("HomeGuardStatus","TYPE="+cause.javaClass.simpleName+" AT="+
        cause.stackTrace.take(3).joinToString("|") { it.className+"."+it.methodName+":"+it.lineNumber })
    }
    promise.reject(code,code,null)
  }
  private fun authorize(promise:Promise,ok:()->Unit) { handler.post {
    val activity=appContext.currentActivity as? FragmentActivity
    if(activity==null) { promise.reject("NO_ACTIVITY","NO_ACTIVITY",null); return@post }
    val auth=BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL
    val manager=BiometricManager.from(activity)
    if(manager.canAuthenticate(auth)!=BiometricManager.BIOMETRIC_SUCCESS) {
      promise.reject("SCREEN_LOCK_REQUIRED","ตั้งค่าล็อกหน้าจอก่อนใช้งาน",null); return@post
    }
    val biometric=BiometricPrompt(activity,ContextCompat.getMainExecutor(activity),object:BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(result:BiometricPrompt.AuthenticationResult) { ok() }
      override fun onAuthenticationError(code:Int,message:CharSequence) { promise.reject("UNLOCK_CANCELLED","ยกเลิกการยืนยันตัวตน",null) }
    })
    biometric.authenticate(BiometricPrompt.PromptInfo.Builder().setTitle("ยืนยัน S3 HomeGuard")
      .setSubtitle("เปิดเซสชันควบคุมอุปกรณ์ใกล้ตัว").setAllowedAuthenticators(auth).build())
  } }
  private fun provision(raw:String,promise:Promise) {
    if(pairing!=null) { promise.reject("PAIRING_BUSY","PAIRING_BUSY",null); return }
    val future=CompletableFuture<Map<String,Any?>>()
    pairing=future
    future.whenComplete { value,error ->
      pairing=null; local.close()
      if(error==null) promise.resolve(value) else reject(promise,error)
    }
    engine.submit {
      val req=SecureCodec.parse(raw.toByteArray(),32768)
      val id=SecureCodec.string(req,"deviceId"); SecureCodec.uuidBytes(id)
      val label=SecureCodec.string(req,"label"); require(label.length in 1..60)
      val brokerId=SecureCodec.string(req,"brokerId"); val broker=BrokerConfig.validate(vault.load(brokerId))
      val deviceUsername=SecureCodec.string(req,"deviceUsername"); val devicePassword=SecureCodec.string(req,"devicePassword")
      if(broker["mode"].asString=="private") {
        require(deviceUsername.isNotBlank() && devicePassword.isNotBlank() && deviceUsername!=broker["username"].asString) { "SEPARATE_DEVICE_CREDENTIALS_REQUIRED" }
      }
      local.open(req,{ _ -> engine.submit {
        if(future.isDone) return@submit
        val existing=req["handle"]?.asString?.takeIf { it.isNotEmpty() }
        val handle=existing ?: UUID.randomUUID().toString()
        val record=if(existing!=null) vault.load(handle) else JsonObject().apply {
          addProperty("kind","device"); addProperty("device_id",id); addProperty("label",label)
          addProperty("root",SecureCodec.b64(SecureCodec.random(32))); addProperty("kid",1)
          addProperty("bootstrap_count",0); addProperty("paired",false); addProperty("paired_at",System.currentTimeMillis())
        }
        require(record["device_id"].asString==id)
        val root=SecureCodec.from64(record["root"].asString,32)
        val tx=UUID.randomUUID().toString()
        val target=broker.deepCopy().apply {
          remove("kind"); remove("label"); addProperty("username",deviceUsername); addProperty("password",devicePassword)
        }
        val body=JsonObject().apply {
          addProperty("v",1); addProperty("op",if(existing==null) "provision" else "stage_broker")
          addProperty("device_id",id); addProperty("tx",tx); add("broker",target)
          if(existing==null) {
            addProperty("root_key",record["root"].asString); addProperty("kid",1)
            addProperty("wifi_ssid",SecureCodec.string(req,"wifiSsid")); addProperty("wifi_password",SecureCodec.string(req,"wifiPassword"))
          }
        }
        if(existing!=null) record.add("pending_broker",JsonObject().apply { addProperty("broker_id",brokerId); addProperty("tx",tx) })
        else record.addProperty("broker_id",brokerId)
        vault.save(handle,record) // keep recovery state before device-side commit
        local.sendBundle(body,root,{ _ -> engine.submit {
          root.fill(0); body.remove("root_key"); body.remove("wifi_password")
          if(future.isDone) return@submit
          if(existing==null) { record.addProperty("paired",true); vault.save(handle,record) }
          future.complete(mapOf("handle" to handle,"deviceId" to id,"label" to label,"brokerId" to brokerId,"migration" to (existing!=null)))
        }.exceptionally { error -> future.completeExceptionally(error); null } },{ error -> root.fill(0); future.completeExceptionally(error) })
      }.exceptionally { error -> future.completeExceptionally(error); null } },{ error -> future.completeExceptionally(error) })
    }.exceptionally { error -> future.completeExceptionally(error); null }
  }
  private fun selfTest():Map<String,Any> {
    val expected="3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865"
    val output=SecureCodec.hkdf(ByteArray(22){11},ByteArray(13){it.toByte()},ByteArray(10){(240+it).toByte()},42)
    require(SecureCodec.hex(output)==expected) { "HKDF_SELFTEST_FAILED" }
    val key=ByteArray(32){it.toByte()}; val iv=SecureCodec.nonce(1UL); val plain="HomeGuard known test".toByteArray()
    val aad="selftest-public-key-only".toByteArray(); val ct=SecureCodec.encrypt(key,iv,aad,plain)
    require(SecureCodec.decrypt(key,iv,aad,ct).contentEquals(plain))
    ct[ct.lastIndex]=(ct.last().toInt() xor 1).toByte()
    var rejected=false; try { SecureCodec.decrypt(key,iv,aad,ct) } catch(_:Exception) { rejected=true }
    require(rejected); key.fill(0); output.fill(0)
    // Public test credential only. This runs the same protobuf/SRP constructor inside the minified APK.
    val testUser="homeguard-selftest"
    val srp=com.espressif.provisioning.security.Security2(testUser,"PUBLIC-SELFTEST-CREDENTIAL-ONLY",1)
    try {
      val hello=srp.getNextRequestInSession(null) ?: error("SRP_PROTOBUF_SELFTEST_FAILED")
      val packet=espressif.Session.SessionData.parseFrom(hello)
      require(packet.secVer==espressif.Session.SecSchemeVersion.SecScheme2 &&
        packet.sec2.hasSc0() && packet.sec2.sc0.clientUsername.toStringUtf8()==testUser &&
        packet.sec2.sc0.clientPubkey.size() in 1..384) { "SRP_PROTOBUF_SELFTEST_FAILED" }
      hello.fill(0)
    } finally { srp.destroy() }
    return mapOf("hkdf" to true,"aesGcm" to true,"rejectTag" to true,"srpPacket" to true,"native" to true,"time" to System.currentTimeMillis())
  }
}
