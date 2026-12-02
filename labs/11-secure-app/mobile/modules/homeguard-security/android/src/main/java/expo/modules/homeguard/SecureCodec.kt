package expo.modules.homeguard

import com.google.gson.*
import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import java.io.StringReader
import java.nio.ByteBuffer
import java.security.SecureRandom
import java.util.Base64
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/** ไม่มี Android/UI dependency เพื่อรัน protocol tests บน JVM ได้จริง */
object SecureCodec {
  val rng = SecureRandom()
  const val ZERO_SID = "00000000000000000000000000000000"
  fun random(size: Int) = ByteArray(size).also { rng.nextBytes(it) }
  fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }
  fun unhex(text: String): ByteArray {
    require(text.length % 2 == 0 && text.matches(Regex("[0-9a-f]+")))
    return text.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
  }
  fun uuidBytes(text: String): ByteArray {
    require(text.matches(Regex("[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")))
    val uuid = UUID.fromString(text)
    return ByteBuffer.allocate(16).putLong(uuid.mostSignificantBits).putLong(uuid.leastSignificantBits).array()
  }
  fun b64(bytes: ByteArray): String = Base64.getEncoder().encodeToString(bytes)
  fun from64(text: String, length: Int? = null): ByteArray {
    val bytes = Base64.getDecoder().decode(text)
    require(b64(bytes) == text && (length == null || bytes.size == length))
    return bytes
  }
  fun hkdf(root: ByteArray, salt: ByteArray, info: ByteArray, length: Int = 32): ByteArray {
    require(length in 1..8160)
    val mac = Mac.getInstance("HmacSHA256")
    mac.init(SecretKeySpec(salt, "HmacSHA256"))
    val prk = mac.doFinal(root)
    mac.init(SecretKeySpec(prk, "HmacSHA256"))
    var block = byteArrayOf()
    val result = java.io.ByteArrayOutputStream()
    for (i in 1..((length + 31) / 32)) {
      mac.update(block); mac.update(info); block = mac.doFinal(byteArrayOf(i.toByte()))
      result.write(block)
    }
    prk.fill(0); block.fill(0)
    return result.toByteArray().copyOf(length)
  }
  fun key(root: ByteArray, salt: ByteArray, phase: String, direction: String) =
    hkdf(root, salt, "secure-iot/v1/$phase/$direction".toByteArray(Charsets.US_ASCII))
  fun nonce(seq: ULong) = ByteBuffer.allocate(12).putInt(0).putLong(seq.toLong()).array()
  fun aad(kid: Int, sid: String, seq: String, topic: String) =
    "v1|$kid|$sid|$seq|$topic".toByteArray(Charsets.US_ASCII)
  fun encrypt(key: ByteArray, nonce: ByteArray, aad: ByteArray, plain: ByteArray): ByteArray {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, nonce))
    cipher.updateAAD(aad)
    return cipher.doFinal(plain)
  }
  fun decrypt(key: ByteArray, nonce: ByteArray, aad: ByteArray, combined: ByteArray): ByteArray {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, nonce))
    cipher.updateAAD(aad)
    return cipher.doFinal(combined)
  }
  /** Strict JSON + duplicate fields/depth/count bounds before building objects. */
  fun parse(bytes: ByteArray, max: Int = 2048): JsonObject {
    require(bytes.size <= max)
    val text = Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString()
    val reader = JsonReader(StringReader(text)).apply { strictness = Strictness.STRICT }
    fun read(depth: Int): JsonElement {
      require(depth <= 5)
      return when (reader.peek()) {
        JsonToken.BEGIN_OBJECT -> JsonObject().also { obj ->
          reader.beginObject(); var count = 0
          while (reader.hasNext()) {
            require(++count <= 32)
            val name = reader.nextName(); require(name.length <= 64 && !obj.has(name))
            obj.add(name, read(depth + 1))
          }; reader.endObject()
        }
        JsonToken.BEGIN_ARRAY -> JsonArray().also { arr ->
          reader.beginArray(); while (reader.hasNext()) { require(arr.size() < 32); arr.add(read(depth + 1)) }; reader.endArray()
        }
        JsonToken.STRING -> JsonPrimitive(reader.nextString())
        JsonToken.NUMBER -> JsonPrimitive(reader.nextString().toBigDecimal())
        JsonToken.BOOLEAN -> JsonPrimitive(reader.nextBoolean())
        JsonToken.NULL -> { reader.nextNull(); JsonNull.INSTANCE }
        else -> error("invalid JSON")
      }
    }
    val value = read(0)
    require(reader.peek() == JsonToken.END_DOCUMENT && value.isJsonObject)
    return value.asJsonObject
  }
  fun string(obj: JsonObject, field: String): String {
    val value = obj[field]; require(value != null && value.isJsonPrimitive && value.asJsonPrimitive.isString)
    return value.asString
  }
  fun decimal(obj: JsonObject, field: String): ULong {
    val value = string(obj, field)
    require(value.matches(Regex("0|[1-9][0-9]{0,19}")))
    return value.toULong()
  }
  fun seal(key: ByteArray, kid: Int, sid: String, seq: ULong, topic: String, body: JsonObject): ByteArray {
    val plain = body.toString().toByteArray(); require(plain.size <= 1024)
    val nonce = if (sid == ZERO_SID) random(12) else nonce(seq)
    val encrypted = encrypt(key, nonce, aad(kid, sid, seq.toString(), topic), plain)
    plain.fill(0)
    return JsonObject().apply {
      addProperty("v", 1); addProperty("kid", kid); addProperty("sid", sid); addProperty("seq", seq.toString())
      addProperty("nonce", b64(nonce)); addProperty("ct", b64(encrypted.copyOfRange(0, encrypted.size-16)))
      addProperty("tag", b64(encrypted.takeLast(16).toByteArray()))
    }.toString().toByteArray().also { require(it.size <= 2048) }
  }
  data class Opened(val body: JsonObject, val seq: ULong)
  fun open(key: ByteArray, kid: Int, sid: String, lastSeq: ULong, topic: String, raw: ByteArray): Opened {
    val obj = parse(raw)
    require(obj.keySet() == setOf("v","kid","sid","seq","nonce","ct","tag"))
    require(obj["v"].isJsonPrimitive && obj["v"].asJsonPrimitive.isNumber && obj["v"].toString() == "1")
    require(obj["kid"].isJsonPrimitive && obj["kid"].asJsonPrimitive.isNumber && obj["kid"].toString() == kid.toString())
    require(string(obj,"sid") == sid && sid.matches(Regex("[0-9a-f]{32}")))
    val seq = decimal(obj,"seq")
    require(if (sid == ZERO_SID) seq == 0UL else seq > lastSeq)
    val nonce = from64(string(obj,"nonce"),12)
    require(sid == ZERO_SID || nonce.contentEquals(nonce(seq)))
    val ct = from64(string(obj,"ct")); require(ct.size <= 1024)
    val tag = from64(string(obj,"tag"),16)
    val plain = decrypt(key, nonce, aad(kid,sid,seq.toString(),topic),ct+tag)
    return try { Opened(parse(plain,1024),seq) } finally { plain.fill(0) }
  }
}
