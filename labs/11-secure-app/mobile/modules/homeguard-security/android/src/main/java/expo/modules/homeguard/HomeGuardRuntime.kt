package expo.modules.homeguard

import android.os.SystemClock
import com.google.gson.JsonObject
import com.hivemq.client.mqtt.mqtt3.Mqtt3AsyncClient
import com.hivemq.client.mqtt.mqtt3.Mqtt3Client
import com.hivemq.client.mqtt.datatypes.MqttQos
import java.util.UUID
import java.util.concurrent.*

class HomeGuardRuntime(val vault:KeyVault, private val emit:(String,Map<String,Any?>)->Unit) {
  private val worker=ThreadPoolExecutor(1,1,0,TimeUnit.MILLISECONDS,ArrayBlockingQueue(64))
  private val timer=Executors.newSingleThreadScheduledExecutor()
  private val states=HashMap<String,Connection>()
  @Volatile private var unlockedUntil=0L
  @Volatile private var foreground=true
  private var lastTick=0L
  private data class Pending(val id:String,val kind:String,val started:Long)
  private class Connection(val handle:String,val record:JsonObject,val broker:JsonObject,val candidate:Boolean) {
    var client:Mqtt3AsyncClient?=null; var session:PhoneSession?=null
    var connected=false; var announced=false; var relay1:Boolean?=null; var relay2:Boolean?=null
    var temperature:Double?=null; var humidity:Double?=null; var sensorValid=false
    var pending:Pending?=null; var version=0UL; var lastLease=0L; var attempt=0
    var retryAt=0L; var handshakeAt=0L; var incomingAt=0L; var incomingCount=0
    var generation=0; var error=""; var lastSensor=0L
  }
  init { timer.scheduleAtFixedRate({ enqueue { tick() } },1,1,TimeUnit.SECONDS) }
  fun <T> submit(block:()->T):CompletableFuture<T> {
    val future=CompletableFuture<T>()
    try { worker.execute { try { future.complete(block()) } catch(e:Exception) { future.completeExceptionally(e) } } }
    catch(e:Exception) { future.completeExceptionally(e) }
    return future
  }
  private fun enqueue(block:()->Unit) { try { worker.execute { try { block() } catch(_:Exception) {} } } catch(_:RejectedExecutionException) {} }
  fun authorize() { foreground=true; unlockedUntil=SystemClock.elapsedRealtime()+300000 }
  fun lockNow() { foreground=false; unlockedUntil=0 }
  fun background() { foreground=false; unlockedUntil=0; states.values.forEach { close(it,"APP_LOCKED") } }
  fun listBrokers():List<Map<String,Any>> {
    if(vault.profiles().isEmpty()) {
      val id=UUID.randomUUID().toString()
      val profile=JsonObject().apply { addProperty("kind","broker"); addProperty("label","EMQX • ห้องเรียน")
        addProperty("host","broker.emqx.io"); addProperty("port",8883); addProperty("path","/mqtt")
        addProperty("transport","tls"); addProperty("mode","public-lab"); addProperty("username",""); addProperty("password","")
        addProperty("ca",vault.trustDefault()) }
      vault.save(id,BrokerConfig.validate(profile))
    }
    return vault.profiles()
  }
  fun saveBroker(raw:String):Map<String,Any> {
    val obj=BrokerConfig.validate(SecureCodec.parse(raw.toByteArray(),32768))
    val id=obj["id"]?.asString ?: UUID.randomUUID().toString()
    // Profiles are immutable while assigned; migration creates a new candidate profile.
    require(vault.devices().none { it["brokerId"]==id }) { "BROKER_IN_USE_CREATE_NEW_PROFILE" }
    obj.remove("id"); obj.addProperty("kind","broker"); vault.save(id,obj)
    return vault.publicBroker(id,obj)
  }
  fun probeBroker(id:String):CompletableFuture<Boolean> {
    val profile=BrokerConfig.validate(vault.load(id))
    var builder=Mqtt3Client.builder().identifier("hg-probe-"+UUID.randomUUID()).serverHost(profile["host"].asString)
      .serverPort(profile["port"].asInt).sslConfig().trustManagerFactory(BrokerConfig.trust(profile))
      .protocols(listOf("TLSv1.3","TLSv1.2")).handshakeTimeout(10,TimeUnit.SECONDS).applySslConfig()
    if(profile["transport"].asString=="wss") builder=builder.webSocketConfig().serverPath(profile["path"].asString).applyWebSocketConfig()
    val client=builder.buildAsync(); val future=CompletableFuture<Boolean>()
    var connect=client.connectWith().cleanSession(true).keepAlive(30)
    if(profile["username"]?.asString?.isNotEmpty()==true) connect=connect.simpleAuth().username(profile["username"].asString)
      .password((profile["password"]?.asString ?: "").toByteArray()).applySimpleAuth()
    val timeout=timer.schedule({ future.completeExceptionally(IllegalStateException("BROKER_PROBE_TIMEOUT")) },15,TimeUnit.SECONDS)
    connect.send().whenComplete { _,error -> if(error==null) future.complete(true) else future.completeExceptionally(IllegalStateException("BROKER_TLS_FAILED")) }
    future.whenComplete { _,_ -> timeout.cancel(false); try { client.disconnect() } catch(_:Exception) {} }
    return future
  }
  fun connect(handle:String,candidate:Boolean=false) {
    require(foreground && SystemClock.elapsedRealtime()<unlockedUntil) { "UNLOCK_REQUIRED" }
    states.remove(handle)?.let { close(it,"") }
    val record=vault.load(handle); require(record["kind"].asString=="device" && record["paired"].asBoolean)
    require(states.size<5) { "DEVICE_LIMIT" }
    val brokerId=if(candidate) record.getAsJsonObject("pending_broker")["broker_id"].asString else record["broker_id"].asString
    val broker=BrokerConfig.validate(vault.load(brokerId))
    val state=Connection(handle,record,broker,candidate)
    record.remove("root")
    states[handle]=state; start(state)
  }
  private fun start(state:Connection) {
    if(!foreground || SystemClock.elapsedRealtime()>=unlockedUntil) { close(state,"UNLOCK_REQUIRED"); return }
    val liveRecord=vault.load(state.handle)
    val root=SecureCodec.from64(liveRecord["root"].asString,32)
    liveRecord.remove("root")
    state.version=0UL; state.lastLease=0L
    state.session=try { PhoneSession(state.record["device_id"].asString,state.record["kid"].asInt,root,
      SystemClock::elapsedRealtime,{vault.reserveBootstrap(state.handle)},{sid->
        val record=vault.load(state.handle)
        val history=record.getAsJsonArray("recent_sids") ?: com.google.gson.JsonArray()
        require(history.none { it.asString==sid }) { "SESSION_ID_REUSED" }
        history.add(sid); while(history.size()>32) history.remove(0)
        record.add("recent_sids",history); vault.save(state.handle,record)
      }) } finally { root.fill(0) }
    val generation=++state.generation
    var builder=Mqtt3Client.builder().identifier("hg-phone-"+UUID.randomUUID()).serverHost(state.broker["host"].asString)
      .serverPort(state.broker["port"].asInt).sslConfig().trustManagerFactory(BrokerConfig.trust(state.broker))
      .protocols(listOf("TLSv1.3","TLSv1.2")).handshakeTimeout(10,TimeUnit.SECONDS).applySslConfig()
    if(state.broker["transport"].asString=="wss") builder=builder.webSocketConfig()
      .serverPath(state.broker["path"].asString).applyWebSocketConfig()
    val client=builder.addDisconnectedListener { enqueue { if(state.generation==generation) retry(state,"BROKER_DISCONNECTED") } }.buildAsync()
    state.client=client; state.error=""; notify(state)
    var connect=client.connectWith().cleanSession(true).keepAlive(60)
    val user=state.broker["username"]?.asString ?: ""
    if(user.isNotEmpty()) connect=connect.simpleAuth().username(user).password((state.broker["password"]?.asString ?: "").toByteArray()).applySimpleAuth()
    connect.send().whenComplete { _,error -> enqueue {
      if(state.generation!=generation) return@enqueue
      if(error!=null) { retry(state,"TLS_OR_MQTT_FAILED"); return@enqueue }
      state.connected=true; state.handshakeAt=SystemClock.elapsedRealtime()
      val prefix=state.session!!.prefix
      val subscriptions=listOf("challenge","ack","state","telemetry","presence").map { suffix ->
        client.subscribeWith().topicFilter(prefix+suffix).qos(MqttQos.AT_LEAST_ONCE).callback { packet ->
          if(packet.payloadAsBytes.size<=2048 && !packet.isRetain) enqueue {
            if(state.generation==generation) incoming(state,packet.topic.toString(),packet.payloadAsBytes)
          }
        }.send()
      }
      CompletableFuture.allOf(*subscriptions.toTypedArray()).whenComplete { _,subError -> enqueue {
        if(state.generation!=generation) return@enqueue
        if(subError!=null) { retry(state,"SUBSCRIBE_FAILED"); return@enqueue }
        state.handshakeAt=SystemClock.elapsedRealtime()
        publish(state,"hello",state.session!!.hello()); notify(state)
      } }
    } }
  }
  private fun publish(state:Connection,suffix:String,bytes:ByteArray) {
    val client=state.client ?: error("BROKER_OFFLINE")
    require(state.connected)
    val generation=state.generation
    client.publishWith().topic(state.session!!.prefix+suffix).qos(MqttQos.AT_LEAST_ONCE).retain(false).payload(bytes).send()
      .whenComplete { _,error -> if(error!=null) enqueue { if(state.generation==generation) retry(state,"PUBLISH_FAILED") } }
  }
  private fun incoming(state:Connection,topic:String,raw:ByteArray) {
    val now=SystemClock.elapsedRealtime()
    if(now-state.incomingAt>=1000) { state.incomingAt=now; state.incomingCount=0 }
    if(++state.incomingCount>20) return
    val session=state.session ?: return
    try {
      if(topic==session.prefix+"challenge") { publish(state,"cmd",session.acceptChallenge(raw)); return }
      val body=session.accept(topic,raw)
      if(session.authenticated && !state.announced) {
        state.announced=true; state.attempt=0
        send(state,"get_state"); emit("onDiagnostic",mapOf("code" to "DEVICE_AUTHENTICATED","handle" to state.handle))
      }
      when(body["type"].asString) {
        "state" -> {
          val version=SecureCodec.decimal(body,"state_version")
          require(version>=state.version); state.version=version
          state.relay1=body["relay1"].asBoolean; state.relay2=body["relay2"].asBoolean
        }
        "telemetry" -> { state.sensorValid=body["valid"].asBoolean; state.lastSensor=now
          state.temperature=if(state.sensorValid) body["temperature_c"].asDouble else null
          state.humidity=if(state.sensorValid) body["humidity_pct"].asDouble else null }
        "ack" -> if(state.pending?.id==body["request_id"].asString) {
          val pending=state.pending!!
          if(body["status"].asString=="applied" && pending.kind in listOf("commit_broker","rollback_broker")) {
            val record=vault.load(state.handle); val candidate=record.getAsJsonObject("pending_broker")
            if(pending.kind=="commit_broker") record.addProperty("broker_id",candidate["broker_id"].asString)
            record.remove("pending_broker"); vault.save(state.handle,record)
            emit("onDiagnostic",mapOf("code" to if(pending.kind=="commit_broker") "BROKER_COMMITTED" else "BROKER_ROLLED_BACK","handle" to state.handle))
            close(state,"REOPEN_SESSION"); return
          }
          state.pending=null
          if(body["status"].asString!="applied") state.error="COMMAND_REJECTED"
          send(state,"get_state")
        }
      }
      notify(state)
    } catch(_:Exception) { /* Auth failures are dropped without reflecting payload/error details. */ }
  }
  private fun send(state:Connection,type:String,extra:JsonObject=JsonObject(),track:Boolean=false):String {
    require(foreground && SystemClock.elapsedRealtime()<unlockedUntil)
    val id=UUID.randomUUID().toString(); extra.addProperty("type",type); extra.addProperty("request_id",id)
    publish(state,"cmd",state.session!!.command(extra))
    if(track) state.pending=Pending(id,type,SystemClock.elapsedRealtime())
    return id
  }
  fun relay(handle:String,channel:Int,value:Boolean) {
    val state=states[handle] ?: error("DEVICE_OFFLINE")
    require(channel in 1..2 && state.pending==null && !state.candidate) { "COMMAND_BUSY" }
    val extra=JsonObject().apply { addProperty("relay",channel); addProperty("value",value) }
    send(state,"set_relay",extra,true); notify(state)
  }
  fun commitBroker(handle:String) {
    val state=states[handle] ?: error("DEVICE_OFFLINE"); require(state.candidate && state.pending==null)
    val pending=vault.load(handle).getAsJsonObject("pending_broker") ?: error("NO_CANDIDATE")
    send(state,"commit_broker",JsonObject().apply { addProperty("tx",pending["tx"].asString) },true); notify(state)
  }
  fun rollbackBroker(handle:String) {
    val state=states[handle] ?: error("DEVICE_OFFLINE"); require(state.pending==null)
    val pending=vault.load(handle).getAsJsonObject("pending_broker") ?: error("NO_CANDIDATE")
    send(state,"rollback_broker",JsonObject().apply { addProperty("tx",pending["tx"].asString) },true); notify(state)
  }
  private fun tick() {
    val now=SystemClock.elapsedRealtime(); lastTick=now
    states.values.toList().forEach { state ->
      if(!foreground || now>=unlockedUntil) { close(state,"UNLOCK_REQUIRED"); return@forEach }
      if(state.retryAt>0 && now>=state.retryAt) { state.retryAt=0; start(state); return@forEach }
      if(!state.connected) return@forEach
      val session=state.session ?: return@forEach
      if(!state.announced && now-state.handshakeAt>10000) { retry(state,"HANDSHAKE_TIMEOUT"); return@forEach }
      if(state.announced && !session.canControl()) { retry(state,"AUTHENTICATED_HEARTBEAT_TIMEOUT"); return@forEach }
      if(state.pending!=null && now-state.pending!!.started>8000) {
        state.pending=null; state.relay1=null; state.relay2=null; state.error="COMMAND_TIMEOUT_UNKNOWN"
        send(state,"get_state")
      }
      if(state.announced && now-state.lastLease>=10000) {
        state.lastLease=now; send(state,"renew_lease")
      }
      notify(state)
    }
  }
  private fun retry(state:Connection,code:String) {
    close(state,code)
    if(foreground && SystemClock.elapsedRealtime()<unlockedUntil) {
      state.retryAt=SystemClock.elapsedRealtime()+minOf(60000L,1000L shl minOf(state.attempt++,6))+SecureCodec.rng.nextInt(501)
    }
  }
  private fun close(state:Connection,code:String) {
    state.generation++; state.connected=false; state.announced=false; state.relay1=null; state.relay2=null
    state.sensorValid=false; state.temperature=null; state.humidity=null; state.pending=null; state.retryAt=0
    state.session?.destroy(); state.session=null
    try { state.client?.disconnect() } catch(_:Exception) { }; state.client=null
    state.error=code; notify(state)
  }
  private fun notify(state:Connection) {
    emit("onState",mapOf("handle" to state.handle,"connected" to state.connected,
      "authenticated" to (state.session?.canControl()==true && foreground && SystemClock.elapsedRealtime()<unlockedUntil),
      "relay1" to state.relay1,"relay2" to state.relay2,"temperature" to state.temperature,"humidity" to state.humidity,
      "sensorValid" to state.sensorValid,"sensorAgeMs" to (SystemClock.elapsedRealtime()-state.lastSensor),
      "pending" to (state.pending!=null),"candidate" to state.candidate,"error" to state.error))
  }
  fun forget(handle:String) { states.remove(handle)?.let { close(it,"") }; vault.forget(handle) }
  fun destroy() { background(); timer.shutdownNow(); worker.shutdown() }
}
