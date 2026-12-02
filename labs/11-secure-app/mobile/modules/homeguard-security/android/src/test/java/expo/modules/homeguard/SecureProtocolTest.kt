package expo.modules.homeguard

import com.google.gson.JsonObject
import org.junit.Assert.*
import org.junit.Test
import java.util.UUID

class SecureProtocolTest {
  private val root=ByteArray(32){it.toByte()}
  private val id="00112233-4455-4677-8899-aabbccddeeff"
  private val sid="00112233445566778899aabbccddeeff"
  private fun fixture()=javaClass.getResourceAsStream("/vectors.json")!!.use { SecureCodec.parse(it.readBytes(),8192) }
  @Test fun rfc5869() {
    assertEquals(fixture()["hkdf_rfc5869_a1_hex"].asString,SecureCodec.hex(SecureCodec.hkdf(
      ByteArray(22){11},ByteArray(13){it.toByte()},ByteArray(10){(240+it).toByte()},42)))
  }
  @Test fun pythonAesVectorByteForByte() {
    val v=fixture()
    val result=SecureCodec.encrypt(root,SecureCodec.unhex(v["nonce_hex"].asString),
      SecureCodec.unhex(v["aad_hex"].asString),SecureCodec.unhex(v["plaintext_hex"].asString))
    assertEquals(v["ciphertext_hex"].asString+v["tag_hex"].asString,SecureCodec.hex(result))
    result[result.lastIndex]=(result.last().toInt() xor 1).toByte()
    assertThrows(Exception::class.java) { SecureCodec.decrypt(root,SecureCodec.unhex(v["nonce_hex"].asString),SecureCodec.unhex(v["aad_hex"].asString),result) }
  }
  @Test fun directionalKeysMatchReference() {
    for(direction in listOf("c2d","d2c")) assertEquals(fixture()["session_${direction}_test_hex"].asString,
      SecureCodec.hex(SecureCodec.key(root,SecureCodec.unhex(sid),"session",direction)))
  }
  @Test fun rejectDuplicateInvalidUtf8AndDepth() {
    for(raw in listOf("{\"x\":1,\"x\":2}","{\"x\":NaN}","{\"x\":[[[[[[0]]]]]]}","{} {}"))
      assertThrows(Exception::class.java) { SecureCodec.parse(raw.toByteArray()) }
    assertThrows(Exception::class.java) { SecureCodec.parse(byteArrayOf(123,34,0xc0.toByte(),34,58,48,125)) }
    assertThrows(Exception::class.java) { SecureCodec.parse(ByteArray(2049)) }
  }
  @Test fun sequenceAndBase64Canonical() {
    assertEquals(ULong.MAX_VALUE,SecureCodec.decimal(SecureCodec.parse("{\"s\":\"18446744073709551615\"}".toByteArray()),"s"))
    for(seq in listOf("01","-1","18446744073709551616")) assertThrows(Exception::class.java) {
      SecureCodec.decimal(SecureCodec.parse("{\"s\":\"$seq\"}".toByteArray()),"s")
    }
    assertThrows(Exception::class.java) { SecureCodec.from64("AA") }
    assertThrows(Exception::class.java) { SecureCodec.from64("AA==\n") }
  }
  private class Environment(var now:Long=100,var reserved:Int=0,val seen:MutableSet<String> = HashSet())
  private fun ready(env:Environment):PhoneSession {
    val phone=PhoneSession(id,1,root,{env.now},{env.reserved++},{check(env.seen.add(it))})
    val hello=SecureCodec.open(SecureCodec.key(root,SecureCodec.uuidBytes(id),"bootstrap","c2d"),1,SecureCodec.ZERO_SID,0UL,"iot/v1/$id/hello",phone.hello()).body
    env.now+=100
    val challenge=JsonObject().apply { addProperty("type","challenge"); addProperty("client_challenge",hello["client_challenge"].asString)
      addProperty("session_id",sid); addProperty("uptime_ms","100000") }
    val confirm=phone.acceptChallenge(SecureCodec.seal(SecureCodec.key(root,SecureCodec.uuidBytes(id),"bootstrap","d2c"),1,SecureCodec.ZERO_SID,0UL,"iot/v1/$id/challenge",challenge))
    val body=SecureCodec.open(SecureCodec.key(root,SecureCodec.unhex(sid),"session","c2d"),1,sid,0UL,"iot/v1/$id/cmd",confirm).body
    assertEquals("105000",body["deadline_device_ms"].asString)
    phone.accept("iot/v1/$id/ack",SecureCodec.seal(SecureCodec.key(root,SecureCodec.unhex(sid),"session","d2c"),1,sid,1UL,"iot/v1/$id/ack",
      JsonObject().apply { addProperty("type","ack"); addProperty("request_id",body["request_id"].asString); addProperty("status","applied") }))
    return phone
  }
  @Test fun handshakeAndReplayExpiry() {
    val env=Environment(); val phone=ready(env)
    assertTrue(phone.canControl()); assertEquals(1,env.reserved)
    val state=JsonObject().apply { addProperty("type","state"); addProperty("relay1",false); addProperty("relay2",true)
      addProperty("state_version","1"); addProperty("uptime_ms","100100") }
    val wire=SecureCodec.seal(SecureCodec.key(root,SecureCodec.unhex(sid),"session","d2c"),1,sid,2UL,"iot/v1/$id/state",state)
    phone.accept("iot/v1/$id/state",wire)
    assertThrows(Exception::class.java) { phone.accept("iot/v1/$id/state",wire) }
    env.now+=15001; assertFalse(phone.canControl())
    assertThrows(Exception::class.java) { phone.command(JsonObject().apply { addProperty("type","set_relay") }) }
    phone.destroy(); assertFalse(phone.canControl())
  }
  @Test fun topicKeyAndFutureSessionCannotAuthenticate() {
    val env=Environment(); val phone=ready(env)
    val wrong=SecureCodec.seal(ByteArray(32),1,sid,3UL,"iot/v1/$id/presence",JsonObject().apply { addProperty("type","presence"); addProperty("uptime_ms","100101") })
    assertThrows(Exception::class.java) { phone.accept("iot/v1/$id/presence",wrong) }
    assertThrows(Exception::class.java) { phone.accept("iot/v1/$id/state",wrong) }
    assertThrows(Exception::class.java) { ready(env) } // rejects reused session ID before nonce use
  }
}
