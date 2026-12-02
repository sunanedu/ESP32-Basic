package expo.modules.homeguard

import android.app.KeyguardManager
import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import com.google.gson.JsonObject
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Secret JSON is AES-GCM wrapped with a non-exportable Android Keystore key. */
class KeyVault(private val context: Context) {
  private val dir = File(context.noBackupFilesDir,"homeguard-v1").apply { mkdirs() }
  private val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
  private val alias = "s3-homeguard.wrap.v1"
  @Synchronized private fun wrappingKey(): SecretKey {
    require((context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isDeviceSecure) { "SCREEN_LOCK_REQUIRED" }
    (store.getKey(alias,null) as? SecretKey)?.let { return it }
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply {
      init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256).setRandomizedEncryptionRequired(true).build())
    }.generateKey()
  }
  private fun file(handle: String): AtomicFile {
    require(handle.matches(Regex("[0-9a-f-]{36}")))
    return AtomicFile(File(dir,"$handle.bin"))
  }
  @Synchronized fun save(handle: String, value: JsonObject) {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE,wrappingKey())
    val plain = value.toString().toByteArray()
    val bytes = try { cipher.iv + cipher.doFinal(plain) } finally { plain.fill(0) }
    val atomic = file(handle); val stream = atomic.startWrite()
    try { stream.write(bytes); atomic.finishWrite(stream) } catch(e:Exception) { atomic.failWrite(stream); throw e }
  }
  @Synchronized fun load(handle: String): JsonObject {
    val bytes = file(handle).readFully(); require(bytes.size in 29..131072)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE,wrappingKey(),GCMParameterSpec(128,bytes.copyOfRange(0,12)))
    val plain = cipher.doFinal(bytes,12,bytes.size-12)
    return try { SecureCodec.parse(plain,131072) } finally { plain.fill(0) }
  }
  @Synchronized fun reserveBootstrap(handle: String) {
    val obj = load(handle); val count = obj["bootstrap_count"]?.asLong ?: 0
    require(count < 1048576) { "ROOT_ROTATION_REQUIRED" }
    obj.addProperty("bootstrap_count",count+1); save(handle,obj) // durable before nonce/encryption
  }
  @Synchronized fun forget(handle: String) { file(handle).delete() }
  fun profiles(): List<Map<String,Any>> = dir.listFiles().orEmpty().filter { it.name.endsWith(".bin") }.mapNotNull {
    val handle = it.name.removeSuffix(".bin")
    try {
      val obj = load(handle)
      if (obj["kind"]?.asString != "broker") null else publicBroker(handle,obj)
    } catch(_:Exception) { null }
  }
  fun publicBroker(handle: String, obj: JsonObject): Map<String,Any> = mapOf(
    "id" to handle,"label" to obj["label"].asString,"host" to obj["host"].asString,
    "port" to obj["port"].asInt,"transport" to obj["transport"].asString,
    "path" to obj["path"].asString,"mode" to obj["mode"].asString,
    "hasCredentials" to (obj["username"]?.asString?.isNotEmpty() == true))
  fun trustDefault() = context.assets.open("emqx-ca.crt").bufferedReader().use { it.readText() }
  fun devices(): List<Map<String,Any?>> = dir.listFiles().orEmpty().filter { it.name.endsWith(".bin") }.mapNotNull {
    val handle=it.name.removeSuffix(".bin")
    try {
      val obj=load(handle)
      if(obj["kind"]?.asString!="device" || obj["paired"]?.asBoolean!=true) null else mapOf(
        "handle" to handle,"deviceId" to obj["device_id"].asString,"label" to obj["label"].asString,
        "brokerId" to obj["broker_id"].asString,"pairedAt" to obj["paired_at"].asLong,
        "pendingBroker" to obj.has("pending_broker"))
    } catch(_:Exception) { null }
  }
}
