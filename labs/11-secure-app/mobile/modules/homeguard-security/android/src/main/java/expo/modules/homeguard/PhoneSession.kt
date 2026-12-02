package expo.modules.homeguard

import com.google.gson.JsonObject
import java.security.MessageDigest
import java.util.UUID

/** Serial worker state. No network/UI; sequence spans all topics per direction. */
class PhoneSession(val deviceId:String, private val kid:Int, root:ByteArray,
  private val clock:()->Long, private val reserve:()->Unit, private val remember:(String)->Unit) {
  private val master = root.copyOf()
  private val bootstrapSend = SecureCodec.key(root,SecureCodec.uuidBytes(deviceId),"bootstrap","c2d")
  private val bootstrapReceive = SecureCodec.key(root,SecureCodec.uuidBytes(deviceId),"bootstrap","d2c")
  private var sendKey = byteArrayOf(); private var receiveKey = byteArrayOf()
  private var challenge = ""; private var helloTime = 0L; private var challengeTime = 0L
  private var deviceUptime = 0UL; private var started = 0L
  private var sent = 0UL; private var received = 0UL; private var confirmationId = ""
  var sid = SecureCodec.ZERO_SID; private set
  var authenticated = false; private set
  var lastAuthenticated = 0L; private set
  val prefix = "iot/v1/$deviceId/"
  fun hello():ByteArray {
    reserve(); challenge = SecureCodec.hex(SecureCodec.random(16)); helloTime = clock()
    return SecureCodec.seal(bootstrapSend,kid,SecureCodec.ZERO_SID,0UL,prefix+"hello",JsonObject().apply {
      addProperty("type","hello"); addProperty("client_challenge",challenge)
    })
  }
  fun acceptChallenge(raw:ByteArray):ByteArray {
    require(challenge.isNotEmpty() && clock()-helloTime in 0..2000) { "HANDSHAKE_RTT" }
    val body = SecureCodec.open(bootstrapReceive,kid,SecureCodec.ZERO_SID,0UL,prefix+"challenge",raw).body
    require(SecureCodec.string(body,"type")=="challenge")
    require(MessageDigest.isEqual(SecureCodec.string(body,"client_challenge").toByteArray(),challenge.toByteArray()))
    val nextSid = SecureCodec.string(body,"session_id")
    require(nextSid.matches(Regex("[0-9a-f]{32}")) && nextSid != SecureCodec.ZERO_SID)
    deviceUptime = SecureCodec.decimal(body,"uptime_ms"); require(deviceUptime < Long.MAX_VALUE.toULong()-10000UL)
    remember(nextSid)
    sid=nextSid; challenge=""; challengeTime=clock(); started=clock()
    sendKey=SecureCodec.key(master,SecureCodec.unhex(sid),"session","c2d")
    receiveKey=SecureCodec.key(master,SecureCodec.unhex(sid),"session","d2c")
    master.fill(0); bootstrapSend.fill(0); bootstrapReceive.fill(0)
    sent=0UL; received=0UL; confirmationId=UUID.randomUUID().toString()
    return envelope(JsonObject().apply { addProperty("type","session_confirm"); addProperty("request_id",confirmationId) })
  }
  private fun envelope(body:JsonObject):ByteArray {
    require(sid != SecureCodec.ZERO_SID && sent<1048576UL && clock()-started<86400000) { "SESSION_EXPIRED" }
    val elapsed=clock()-challengeTime; require(elapsed>=0)
    body.addProperty("deadline_device_ms",(deviceUptime+elapsed.toULong()+5000UL).toString())
    sent++
    return SecureCodec.seal(sendKey,kid,sid,sent,prefix+"cmd",body)
  }
  fun command(body:JsonObject):ByteArray {
    require(canControl()) { "DEVICE_NOT_AUTHENTICATED" }; return envelope(body)
  }
  fun canControl()=authenticated && clock()-lastAuthenticated in 0..15000 && clock()-started<86400000 && sent<1048576UL
  fun accept(topic:String,raw:ByteArray):JsonObject {
    require(topic in listOf("ack","state","telemetry","presence").map { prefix+it })
    require(clock()-started<86400000)
    val message=SecureCodec.open(receiveKey,kid,sid,received,topic,raw)
    require(message.seq<=1048576UL)
    val body=message.body; val type=SecureCodec.string(body,"type"); require(topic==prefix+type)
    when(type) {
      "ack" -> {
        val request=SecureCodec.string(body,"request_id"); SecureCodec.uuidBytes(request)
        require(SecureCodec.string(body,"status") in listOf("applied","invalid_schema","expired","unauthorized","busy","safety_lock","invalid_relay","internal_error"))
        if(!authenticated) {
          require(request==confirmationId && SecureCodec.string(body,"status")=="applied" && clock()-challengeTime<=10000)
          authenticated=true
        }
      }
      "state" -> {
        require(authenticated)
        for(name in listOf("relay1","relay2")) require(body[name]?.isJsonPrimitive==true && body[name].asJsonPrimitive.isBoolean)
        SecureCodec.decimal(body,"state_version"); SecureCodec.decimal(body,"uptime_ms")
      }
      "telemetry" -> {
        require(authenticated); SecureCodec.decimal(body,"uptime_ms")
        require(body["valid"]?.isJsonPrimitive==true && body["valid"].asJsonPrimitive.isBoolean)
        if(body["valid"].asBoolean) {
          for(name in listOf("temperature_c","humidity_pct")) require(body[name]?.isJsonPrimitive==true && body[name].asJsonPrimitive.isNumber && body[name].asDouble.isFinite())
          require(body["humidity_pct"].asDouble in 0.0..100.0 && body["temperature_c"].asDouble in -40.0..85.0)
        }
      }
      "presence" -> { require(authenticated); SecureCodec.decimal(body,"uptime_ms") }
      else -> error("MESSAGE_TYPE")
    }
    received=message.seq; lastAuthenticated=clock(); return body
  }
  fun destroy() {
    authenticated=false; master.fill(0); bootstrapSend.fill(0); bootstrapReceive.fill(0)
    sendKey.fill(0); receiveKey.fill(0); sid=SecureCodec.ZERO_SID; challenge=""
  }
}
