/*
 * Lab09 — S3 HomeGuard secure development runtime
 * ESP32-S3 / Arduino-ESP32 3.3.13: ESP-IDF Security2 patch1 + ESP-MQTT
 * พินเดิม: SH1106G SDA8/SCL9, DHT11 DATA4, Relay IN1=16/IN2=17, Button OUT18
 * บอร์ดเปล่าเลือก HG_BARE_BOARD: กด BOOT0 ค้าง2วินาทีเพื่อจับคู่; ค้าง10วินาทีเพื่อล้างเจ้าของ
 * Libraries: Adafruit SH110X, Adafruit GFX, DHT sensor library; ส่วนอื่นมากับ core
 * secrets.h อยู่เฉพาะเครื่อง ห้าม commit; Serial115200 ใช้แสดงรหัสเฉพาะหน้าต่างจับคู่
 * Development: ยังไม่เปิด encrypted NVS, Secure Boot หรือ eFuse; ห้ามใช้กับไฟบ้าน
 */
#include <Arduino.h>
#include <WiFi.h>
#include <Wire.h>
#include <DHT.h>
#include <Adafruit_SH110X.h>
#include <mqtt_client.h>
#include <network_provisioning/manager.h>
#include <network_provisioning/scheme_ble.h>
#include <network_provisioning/scheme_softap.h>
#include <esp32-hal-alloc-ble-mem.h>
#include <driver/gpio.h>
#include <esp_srp.h>
#include <time.h>
#include <atomic>
#include "HgStore.h"
#if __has_include("secrets.h")
#include "secrets.h"
#else
#include "secrets.example.h"
#endif
#if !defined(CONFIG_IDF_TARGET_ESP32S3) || !CONFIG_ESP_PROTOCOMM_SUPPORT_SECURITY_VERSION_2
#error "Requires ESP32-S3 / Arduino-ESP32 3.3.13 with Security2 patch1"
#endif
constexpr uint8_t RELAY_1_PIN=16,RELAY_2_PIN=17,DHT_PIN=4,BUTTON_PIN=18;
constexpr uint8_t OLED_SDA_PIN=8,OLED_SCL_PIN=9;
// scheme_ble เก็บ pointer ไว้จนเริ่ม service จึงใช้ storage ที่อยู่ตลอดอายุโปรแกรม
uint8_t BLE_SERVICE_UUID[16]={0xb4,0xdf,0x5a,0x1c,0x3f,0x6b,0xf4,0xbf,0xea,0x4a,0x82,0x03,0x04,0x90,0x1a,0x02};
constexpr uint8_t OFF_LEVEL=HG_RELAY_ACTIVE_LOW?HIGH:LOW;
constexpr uint8_t ON_LEVEL=HG_RELAY_ACTIVE_LOW?LOW:HIGH;
using namespace hg;
Store store;
SemaphoreHandle_t stateMutex;
QueueHandle_t inbox,actuation;
esp_mqtt_client_handle_t mqtt=nullptr;
std::string brokerUri,brokerCa,brokerUser,brokerPassword,clientId,prefix;
std::atomic<bool> brokerConnected{false},sessionLive{false},forceOff{true},relay1{false},relay2{false};
std::atomic<uint32_t> relayVersion{1},networkGeneration{0};
std::atomic<uint64_t> leaseUntil{0};
uint64_t retryAt=0;uint32_t backoff=1000;
uint64_t presenceAt=0,telemetryAt=0,stateAt=0;
uint32_t reportedVersion=0,bootstrapBudget=0;
uint32_t dropped=0,accepted=0;
bool switchBroker=false,candidate=false,wifiApply=false;
uint64_t candidateUntil=0;
DHT dht(DHT_PIN,DHT11);
Adafruit_SH1106G oled(128,64,&Wire,-1);
bool oledReady=false;

struct Packet{uint32_t generation;uint16_t length;char suffix[8];char wire[2049];};
struct Actuation{uint32_t token;uint64_t deadline;uint8_t relay;bool value;};
struct ActResult{uint32_t token;bool applied;};
QueueHandle_t actResults;
uint32_t actToken=0;
struct Session {
  std::string sid;
  uint8_t txKey[32]{},rxKey[32]{};
  uint64_t sent=0,received=0,started=0;
  bool active=false;
  void clear(){sid.clear();mbedtls_platform_zeroize(txKey,32);mbedtls_platform_zeroize(rxKey,32);sent=received=started=0;active=false;}
} live,pending;
struct Cached{std::string id,status;};
Cached cache[32];size_t cacheAt=0;
std::string pendingRequest;
uint32_t pendingToken=0;
uint64_t pendingActAt=0;

// Safety task แยกจาก TLS/JSON/OLED: ไม่มี network call และไม่คืนค่าONหลัง reconnect
void safetyTask(void*){
  for(;;){
    bool unsafe=forceOff||!brokerConnected||!sessionLive||hg::now()>leaseUntil;
    if(unsafe&&(relay1||relay2)){relay1=false;relay2=false;gpio_set_level(static_cast<gpio_num_t>(RELAY_1_PIN),OFF_LEVEL);gpio_set_level(static_cast<gpio_num_t>(RELAY_2_PIN),OFF_LEVEL);relayVersion++;}
    Actuation cmd;
    if(xQueueReceive(actuation,&cmd,0)==pdTRUE){
      bool applied=!unsafe&&hg::now()<=cmd.deadline&&(cmd.relay==1||cmd.relay==2);
      if(applied){if(cmd.relay==1){relay1=cmd.value;gpio_set_level(static_cast<gpio_num_t>(RELAY_1_PIN),cmd.value?ON_LEVEL:OFF_LEVEL);}else{relay2=cmd.value;gpio_set_level(static_cast<gpio_num_t>(RELAY_2_PIN),cmd.value?ON_LEVEL:OFF_LEVEL);}relayVersion++;}
      ActResult result{cmd.token,applied};xQueueSend(actResults,&result,0);
    }
    vTaskDelay(pdMS_TO_TICKS(10));
  }
}
void resetSessions(){sessionLive=false;forceOff=true;leaseUntil=0;vTaskDelay(pdMS_TO_TICKS(20));live.clear();pending.clear();pendingRequest.clear();pendingToken=0;xQueueReset(actuation);for(auto& c:cache){c.id.clear();c.status.clear();}}
bool publishWire(const char* suffix,const std::string& wire){
  return mqtt&&brokerConnected&&!wire.empty()&&esp_mqtt_client_enqueue(mqtt,(prefix+suffix).c_str(),wire.data(),wire.size(),1,0,true)>=0;
}
bool publishBody(const char* suffix,cJSON* body){
  if(!live.active||live.sent>=1048576||hg::now()-live.started>=86400000)return false;
  return publishWire(suffix,seal(live.txKey,store.kid(),live.sid,++live.sent,prefix+suffix,body));
}
void ack(const std::string& request,const char* status,bool remember=true){
  auto b=object();put(b.get(),"type","ack");put(b.get(),"request_id",request);put(b.get(),"status",status);publishBody("ack",b.get());
  if(remember){cache[cacheAt]={request,status};cacheAt=(cacheAt+1)%32;}
}
void state(){
  auto b=object();put(b.get(),"type","state");cJSON_AddBoolToObject(b.get(),"relay1",relay1);cJSON_AddBoolToObject(b.get(),"relay2",relay2);
  put(b.get(),"state_version",std::to_string(relayVersion.load()));put(b.get(),"uptime_ms",std::to_string(hg::now()));
  publishBody("state",b.get());reportedVersion=relayVersion;stateAt=hg::now();
}
bool exact(cJSON* b,std::initializer_list<const char*> fields){if(cJSON_GetArraySize(b)!=static_cast<int>(fields.size()))return false;for(auto f:fields)if(!get(b,f))return false;return true;}
bool deadline(cJSON* b){uint64_t until;auto now=hg::now();return decimal(str(b,"deadline_device_ms"),until)&&until>=now&&until-now<=5000;}

// MQTT callback รับเฉพาะ topic ของเครื่องนี้ ขนาดจำกัด; ไม่ decrypt และไม่สั่ง GPIO
void mqttEvent(void*,esp_event_base_t,int32_t eventId,void* eventData){
  auto e=static_cast<esp_mqtt_event_handle_t>(eventData);
  if(eventId==MQTT_EVENT_CONNECTED){brokerConnected=true;Serial.println("[MQTT] TLS connected; waiting for application authentication");esp_mqtt_client_subscribe(mqtt,(prefix+"hello").c_str(),1);esp_mqtt_client_subscribe(mqtt,(prefix+"cmd").c_str(),1);}
  else if(eventId==MQTT_EVENT_DISCONNECTED){brokerConnected=false;sessionLive=false;forceOff=true;}
  else if(eventId==MQTT_EVENT_DATA){
    if(e->retain||e->total_data_len>2048||e->current_data_offset!=0||e->data_len!=e->total_data_len)return;
    std::string topic(e->topic,e->topic_len);const char* suffix=nullptr;
    if(topic==prefix+"hello")suffix="hello";else if(topic==prefix+"cmd")suffix="cmd";else return;
    Packet p{};p.generation=networkGeneration;p.length=e->data_len;strcpy(p.suffix,suffix);memcpy(p.wire,e->data,p.length);
    if(xQueueSend(inbox,&p,0)!=pdTRUE)dropped++;
  }
}
void stopMqtt(){brokerConnected=false;resetSessions();networkGeneration++;if(mqtt){esp_mqtt_client_stop(mqtt);esp_mqtt_client_destroy(mqtt);mqtt=nullptr;}xQueueReset(inbox);}
void startMqtt(){
  if(!store.paired()||WiFi.status()!=WL_CONNECTED||time(nullptr)<1767225600||mqtt)return;
  auto b=get(store.cfg.get(),candidate?"candidate_broker":"broker");if(!validBroker(b))return;
  brokerUri=(str(b,"transport")=="wss"?"wss://":"mqtts://")+str(b,"host")+":"+std::to_string(get(b,"port")->valueint)+(str(b,"transport")=="wss"?str(b,"path"):"");
  brokerCa=str(b,"ca");brokerUser=str(b,"username");brokerPassword=str(b,"password");clientId="hg-s3-"+store.id()+"-"+std::to_string(esp_random());
  esp_mqtt_client_config_t conf{};conf.broker.address.uri=brokerUri.c_str();
  if(brokerCa.empty())conf.broker.verification.crt_bundle_attach=esp_crt_bundle_attach;else conf.broker.verification.certificate=brokerCa.c_str();
  conf.broker.verification.skip_cert_common_name_check=false;
  conf.credentials.client_id=clientId.c_str();conf.credentials.username=brokerUser.empty()?nullptr:brokerUser.c_str();conf.credentials.authentication.password=brokerPassword.empty()?nullptr:brokerPassword.c_str();
  conf.session.keepalive=30;conf.session.disable_clean_session=false;conf.network.timeout_ms=5000;conf.network.disable_auto_reconnect=true;
  conf.buffer.size=4096;conf.buffer.out_size=4096;conf.outbox.limit=16384;
  mqtt=esp_mqtt_client_init(&conf);if(!mqtt)return;
  esp_mqtt_client_register_event(mqtt,MQTT_EVENT_ANY,mqttEvent,nullptr);
  if(esp_mqtt_client_start(mqtt)!=ESP_OK){esp_mqtt_client_destroy(mqtt);mqtt=nullptr;}
  retryAt=hg::now()+10000;
}
void handleHello(const std::string& wire){
  if(!store.paired()||hg::now()-pending.started<500)return;
  uint8_t root[32],id[16],receive[32],send[32];if(!store.root(root)||!uuidBytes(store.id(),id))return;
  derive(root,id,"bootstrap","c2d",receive);uint64_t seq=0;auto b=open(receive,store.kid(),ZERO_SID,prefix+"hello",wire,seq);mbedtls_platform_zeroize(receive,32);
  if(!b||!exact(b.get(),{"type","client_challenge"})||str(b.get(),"type")!="hello"){mbedtls_platform_zeroize(root,32);return;}
  uint8_t challenge[16];if(!unhex(str(b.get(),"client_challenge"),challenge,16)){mbedtls_platform_zeroize(root,32);return;}
  if(bootstrapBudget==0){if(!store.reserveBootstrap()){mbedtls_platform_zeroize(root,32);return;}bootstrapBudget=64;}bootstrapBudget--;
  pending.clear();uint8_t sid[16];esp_fill_random(sid,16);pending.sid=hex(sid,16);pending.started=hg::now();
  derive(root,sid,"session","c2d",pending.rxKey);derive(root,sid,"session","d2c",pending.txKey);derive(root,id,"bootstrap","d2c",send);mbedtls_platform_zeroize(root,32);
  auto reply=object();put(reply.get(),"type","challenge");put(reply.get(),"client_challenge",str(b.get(),"client_challenge"));put(reply.get(),"session_id",pending.sid);put(reply.get(),"uptime_ms",std::to_string(hg::now()));
  publishWire("challenge",seal(send,store.kid(),ZERO_SID,0,prefix+"challenge",reply.get()));mbedtls_platform_zeroize(send,32);
}
void handleCmd(const std::string& wire){
  auto envelope=parse(wire);if(!envelope)return;auto sid=str(envelope.get(),"sid");bool confirming=!pending.sid.empty()&&sid==pending.sid;
  Session& s=confirming?pending:live;if(s.sid.empty()||sid!=s.sid||hg::now()-s.started>=86400000)return;
  uint64_t seq;auto b=open(s.rxKey,store.kid(),s.sid,prefix+"cmd",wire,seq);if(!b||seq<=s.received||seq>1048576){dropped++;return;}
  auto type=str(b.get(),"type"),request=str(b.get(),"request_id");uint8_t uuid[16];if(!uuidBytes(request,uuid))return;
  if(confirming){
    if(hg::now()-pending.started>10000||type!="session_confirm"||seq!=1||!deadline(b.get())||!exact(b.get(),{"type","request_id","deadline_device_ms"}))return;
    Session next=pending;resetSessions();live=next;next.clear();live.active=true;live.received=seq;
    sessionLive=true;forceOff=candidate;leaseUntil=hg::now()+30000;
    ack(request,"applied");state();Serial.println("[AUTH] Fresh application session confirmed");return;
  }
  if(!s.active)return;
  s.received=seq;accepted++;
  for(auto& c:cache)if(c.id==request){ack(request,c.status.c_str(),false);state();return;}
  if(!deadline(b.get())){ack(request,"expired");return;}
  if(type=="set_relay"){
    if(!exact(b.get(),{"type","request_id","deadline_device_ms","relay","value"})||!cJSON_IsBool(get(b.get(),"value"))||!cJSON_IsNumber(get(b.get(),"relay"))){ack(request,"invalid_schema");return;}
    auto relay=get(b.get(),"relay")->valuedouble;if(relay!=1&&relay!=2){ack(request,"invalid_relay");return;}
    if(candidate||forceOff){ack(request,"safety_lock");return;}
    if(pendingToken){ack(request,"busy");return;}
    uint64_t until;decimal(str(b.get(),"deadline_device_ms"),until);Actuation cmd{++actToken,until,static_cast<uint8_t>(relay),cJSON_IsTrue(get(b.get(),"value"))!=0};
    if(xQueueSend(actuation,&cmd,0)!=pdTRUE){ack(request,"busy");return;}pendingRequest=request;pendingToken=cmd.token;pendingActAt=hg::now();return;
  }
  if(type=="get_state"||type=="renew_lease"){
    if(!exact(b.get(),{"type","request_id","deadline_device_ms"})){ack(request,"invalid_schema");return;}
    if(type=="renew_lease")leaseUntil=hg::now()+30000;ack(request,"applied");state();return;
  }
  if(type=="commit_broker"||type=="rollback_broker"){
    if(!exact(b.get(),{"type","request_id","deadline_device_ms","tx"})){ack(request,"invalid_schema");return;}
    auto tx=str(b.get(),"tx");
    if(tx==str(store.cfg.get(),"last_tx")&&type==str(store.cfg.get(),"last_action")){ack(request,"applied");return;}
    if(tx!=str(store.cfg.get(),"candidate_tx")||!get(store.cfg.get(),"candidate_broker")){ack(request,"invalid_schema");return;}
    auto copy=Json(cJSON_Duplicate(store.cfg.get(),true),cJSON_Delete);
    if(type=="commit_broker"){
      if(!candidate){ack(request,"safety_lock");return;}
      cJSON_ReplaceItemInObjectCaseSensitive(copy.get(),"broker",cJSON_Duplicate(get(copy.get(),"candidate_broker"),true));
    }
    cJSON_DeleteItemFromObjectCaseSensitive(copy.get(),"candidate_broker");cJSON_DeleteItemFromObjectCaseSensitive(copy.get(),"candidate_tx");cJSON_DeleteItemFromObjectCaseSensitive(copy.get(),"last_tx");cJSON_DeleteItemFromObjectCaseSensitive(copy.get(),"last_action");put(copy.get(),"last_tx",tx);put(copy.get(),"last_action",type);
    auto old=std::move(store.cfg);store.cfg=std::move(copy);if(!store.save()){store.cfg=std::move(old);ack(request,"internal_error");return;}
    ack(request,"applied");forceOff=true;candidate=false;switchBroker=true;retryAt=hg::now()+1500;return;
  }
  ack(request,"invalid_schema");
}

// Local Security2 endpoint: ข้อมูลเข้ารหัสทุก chunk และตอบ proof หลัง NVS บันทึกสำเร็จ
std::atomic<bool> provisioning{false},provisioningStopped{false};
bool provisioningStopping=false,nextBle=true;
std::atomic<uint64_t> pairingUntil{0},closeLocalAt{0};
char* srpSalt=nullptr;char* srpVerifier=nullptr;int srpVerifierLen=0;
network_prov_security2_params_t srpParams{};
std::string srpUser,srpPassword,apPassword,serviceName,transfer,transferTx;
size_t transferLength=0,transferIndex=0;
esp_err_t configEndpoint(uint32_t,const uint8_t* input,ssize_t inputLength,uint8_t** output,ssize_t* outputLength,void*){
  if(inputLength<=0||inputLength>8192)return ESP_ERR_INVALID_ARG;
  if(xSemaphoreTake(stateMutex,pdMS_TO_TICKS(1000))!=pdTRUE)return ESP_ERR_TIMEOUT;
  auto response=object();auto b=parse(std::string(reinterpret_cast<const char*>(input),inputLength),8192);
  put(response.get(),"status","rejected");
  if(provisioning&&hg::now()<pairingUntil&&b){
    auto op=str(b.get(),"op");
    if(op=="identity"){put(response.get(),"device_id",store.id());}
    else if(op=="begin"){
      auto length=get(b.get(),"length");uint8_t tx[16];
      if(cJSON_IsNumber(length)&&length->valuedouble>=1&&length->valuedouble<=16000&&floor(length->valuedouble)==length->valuedouble&&uuidBytes(str(b.get(),"tx"),tx)){
        transfer.clear();transferTx=str(b.get(),"tx");transferLength=length->valueint;transferIndex=0;cJSON_ReplaceItemInObjectCaseSensitive(response.get(),"status",cJSON_CreateString("ready"));
      }
    }else if(op=="chunk"&&str(b.get(),"tx")==transferTx){
      auto index=get(b.get(),"index");std::vector<uint8_t> data;
      if(cJSON_IsNumber(index)&&index->valuedouble==transferIndex&&un64(str(b.get(),"data"),data,128)&&!data.empty()&&transfer.size()+data.size()<=transferLength){
        transfer.append(reinterpret_cast<char*>(data.data()),data.size());cJSON_AddNumberToObject(response.get(),"index",transferIndex++);mbedtls_platform_zeroize(data.data(),data.size());
      }
    }else if(op=="finish"&&str(b.get(),"tx")==transferTx&&transfer.size()==transferLength){
      auto bundle=parse(transfer,16000);bool ok=false;uint8_t root[32];memset(root,0,32);
      if(bundle&&str(bundle.get(),"tx")==transferTx&&str(bundle.get(),"device_id")==store.id()&&validBroker(get(bundle.get(),"broker"))){
        auto action=str(bundle.get(),"op");auto copy=Json(cJSON_Duplicate(store.cfg.get(),true),cJSON_Delete);
        if(action=="provision"&&!store.paired()){
          std::vector<uint8_t> key;auto ssid=str(bundle.get(),"wifi_ssid"),password=str(bundle.get(),"wifi_password");
          if(ssid.size()>=1&&ssid.size()<=32&&password.size()<=63&&un64(str(bundle.get(),"root_key"),key,32)&&key.size()==32&&cJSON_IsNumber(get(bundle.get(),"kid"))&&get(bundle.get(),"kid")->valuedouble==1){
            memcpy(root,key.data(),32);put(copy.get(),"root_key",b64(root,32));cJSON_AddNumberToObject(copy.get(),"kid",1);put(copy.get(),"wifi_ssid",ssid);put(copy.get(),"wifi_password",password);put(copy.get(),"bootstrap_reserved","0");cJSON_AddItemToObject(copy.get(),"broker",cJSON_Duplicate(get(bundle.get(),"broker"),true));ok=true;wifiApply=true;
          }if(!key.empty())mbedtls_platform_zeroize(key.data(),key.size());
        }else if(action=="stage_broker"&&store.paired()&&!get(copy.get(),"candidate_broker")){
          store.root(root);cJSON_AddItemToObject(copy.get(),"candidate_broker",cJSON_Duplicate(get(bundle.get(),"broker"),true));put(copy.get(),"candidate_tx",transferTx);ok=true;
        }
        if(ok){auto old=std::move(store.cfg);store.cfg=std::move(copy);if(!store.save()){store.cfg=std::move(old);ok=false;}}
      }
      if(ok){cJSON_ReplaceItemInObjectCaseSensitive(response.get(),"status",cJSON_CreateString("stored"));put(response.get(),"proof",proof(root,transferTx,store.id()));closeLocalAt=hg::now()+1800;candidate=get(store.cfg.get(),"candidate_broker")!=nullptr;candidateUntil=candidate?hg::now()+60000:0;switchBroker=true;retryAt=hg::now()+2500;Serial.println("[PAIR] Secure bundle stored; proof returned");}
      mbedtls_platform_zeroize(root,32);if(!transfer.empty())mbedtls_platform_zeroize(&transfer[0],transfer.size());transfer.clear();transferTx.clear();
    }
  }
  auto raw=dump(response.get());*output=static_cast<uint8_t*>(malloc(raw.size()));if(*output)memcpy(*output,raw.data(),raw.size());*outputLength=raw.size();xSemaphoreGive(stateMutex);return *output?ESP_OK:ESP_ERR_NO_MEM;
}
void closeProvisioning(){
  if(provisioningStopping)return;
  provisioning=false;provisioningStopped=false;provisioningStopping=true;
  // Arduino WiFiGeneric จะ deinit เมื่อได้รับ NETWORK_PROV_END ห้าม deinit ซ้ำจาก loop
  network_prov_mgr_stop_provisioning();
}
void finishProvisioningCleanup(){
  free(srpSalt);free(srpVerifier);srpSalt=srpVerifier=nullptr;srpParams={};
  if(!srpPassword.empty())mbedtls_platform_zeroize(&srpPassword[0],srpPassword.size());srpPassword.clear();apPassword.clear();
  if(!transfer.empty())mbedtls_platform_zeroize(&transfer[0],transfer.size());transfer.clear();transferTx.clear();closeLocalAt=0;provisioningStopping=false;provisioningStopped=false;Serial.println("[PAIR] Window closed; transport cleanup complete");
}
void openProvisioning(){
  if(provisioning||provisioningStopping)return;
  WiFi.mode(WIFI_STA);WiFi.STA.begin(false);
  stopMqtt();uint8_t random[16];esp_fill_random(random,16);srpPassword=hex(random,16);esp_fill_random(random,16);apPassword=hex(random,8);srpUser="homeguard";serviceName="HG_"+store.id().substr(0,8);
  if(esp_srp_gen_salt_verifier(srpUser.c_str(),srpUser.size(),srpPassword.c_str(),srpPassword.size(),&srpSalt,16,&srpVerifier,&srpVerifierLen)!=ESP_OK){Serial.println("[PAIR] SRP generation failed");return;}
  srpParams.salt=srpSalt;srpParams.salt_len=16;srpParams.verifier=srpVerifier;srpParams.verifier_len=srpVerifierLen;
  network_prov_mgr_config_t config{};config.scheme=nextBle?network_prov_scheme_ble:network_prov_scheme_softap;config.scheme_event_handler=NETWORK_PROV_EVENT_HANDLER_NONE;
  bool ok=network_prov_mgr_init(config)==ESP_OK;
  if(ok)ok=network_prov_mgr_disable_auto_stop(1000)==ESP_OK;
  if(ok)ok=network_prov_mgr_endpoint_create("hg-config")==ESP_OK;
  if(ok&&nextBle)ok=network_prov_scheme_ble_set_service_uuid(BLE_SERVICE_UUID)==ESP_OK;
  if(ok)ok=network_prov_mgr_start_provisioning(NETWORK_PROV_SECURITY_2,&srpParams,serviceName.c_str(),nextBle?nullptr:apPassword.c_str())==ESP_OK;
  if(ok)ok=network_prov_mgr_endpoint_register("hg-config",configEndpoint,nullptr)==ESP_OK;
  if(!ok){network_prov_mgr_deinit();free(srpSalt);free(srpVerifier);srpSalt=srpVerifier=nullptr;Serial.println("[PAIR] Start failed; closed");return;}
  provisioning=true;pairingUntil=hg::now()+120000;closeLocalAt=0;
  // รหัสแสดงเฉพาะท้องถิ่น ห้ามเก็บ Serial log นี้ใน repository
  Serial.printf("[LOCAL_PAIR] {\"device_id\":\"%s\",\"transport\":\"%s\",\"service\":\"%s\",\"username\":\"%s\",\"password\":\"%s\",\"ap_password\":\"%s\",\"service_uuid\":\"021a9004-0382-4aea-bff4-6b3f1c5adfb4\"}\n",store.id().c_str(),nextBle?"ble":"softap",serviceName.c_str(),srpUser.c_str(),srpPassword.c_str(),apPassword.c_str());
}

void serialAndButton(){
  static std::string line;while(Serial.available()){
    char c=Serial.read();if(c=='\n'||c=='\r'){
      if(line=="transport ble"){nextBle=true;Serial.println("[PAIR] Next physical window: BLE");}
      else if(line=="transport softap"){nextBle=false;Serial.println("[PAIR] Next physical window: SoftAP");}
      else if(line=="status")Serial.printf("[STATUS] paired=%d wifi=%d mqtt=%d authenticated=%d gpio16=%d gpio17=%d version=%lu accepted=%lu dropped=%lu candidate=%d\n",store.paired(),WiFi.status()==WL_CONNECTED,brokerConnected.load(),sessionLive.load(),gpio_get_level(static_cast<gpio_num_t>(RELAY_1_PIN)),gpio_get_level(static_cast<gpio_num_t>(RELAY_2_PIN)),static_cast<unsigned long>(relayVersion.load()),static_cast<unsigned long>(accepted),static_cast<unsigned long>(dropped),candidate);
      else if(line=="identity")Serial.printf("[IDENTITY] %s\n",store.id().c_str());
      line.clear();
    }else if(line.size()<64)line+=c;
  }
  static uint64_t pressed=0;static bool opened=false,revoked=false;
  uint8_t pin=HG_BARE_BOARD?0:BUTTON_PIN;
  if(digitalRead(pin)==LOW){
    if(!pressed)pressed=hg::now();
    if(!opened&&hg::now()-pressed>=2000){opened=true;openProvisioning();}
    if(!revoked&&hg::now()-pressed>=10000){revoked=true;stopMqtt();if(provisioning)closeProvisioning();xSemaphoreTake(stateMutex,portMAX_DELAY);store.revoke();xSemaphoreGive(stateMutex);candidate=false;Serial.println("[OWNER] Physically revoked; all outputs OFF");}
  }else{pressed=0;opened=revoked=false;}
}
void setup(){
  gpio_set_level(static_cast<gpio_num_t>(RELAY_1_PIN),OFF_LEVEL);gpio_set_level(static_cast<gpio_num_t>(RELAY_2_PIN),OFF_LEVEL);gpio_set_direction(static_cast<gpio_num_t>(RELAY_1_PIN),GPIO_MODE_INPUT_OUTPUT);gpio_set_direction(static_cast<gpio_num_t>(RELAY_2_PIN),GPIO_MODE_INPUT_OUTPUT);
  // เปิด input buffer เพื่ออ่านระดับขาจริงระหว่าง QA โดยยังคง output driver เดิม
  gpio_input_enable(static_cast<gpio_num_t>(RELAY_1_PIN));gpio_input_enable(static_cast<gpio_num_t>(RELAY_2_PIN));
  pinMode(HG_BARE_BOARD?0:BUTTON_PIN,HG_BARE_BOARD?INPUT_PULLUP:INPUT);
  Serial.begin(115200);delay(300);Serial.println("[BOOT] S3 HomeGuard development; relays OFF; encrypted NVS NOT enabled");
  stateMutex=xSemaphoreCreateMutex();inbox=xQueueCreate(8,sizeof(Packet));actuation=xQueueCreate(8,sizeof(Actuation));actResults=xQueueCreate(8,sizeof(ActResult));
  xTaskCreatePinnedToCore(safetyTask,"hg-safety",3072,nullptr,4,nullptr,1);
  WiFi.onEvent([](arduino_event_id_t,arduino_event_info_t){provisioningStopped=true;},ARDUINO_EVENT_PROV_END);
  WiFi.mode(WIFI_STA);WiFi.STA.begin(false); // เปิดRFก่อนใช้ CSPRNG สร้างidentity
  if(!store.begin()){Serial.println("[FATAL] NVS unavailable");for(;;)delay(100);}
  // Pending migration ที่ reboot ก่อน commit กลับ broker เดิมเสมอ
  if(get(store.cfg.get(),"candidate_broker")){cJSON_DeleteItemFromObjectCaseSensitive(store.cfg.get(),"candidate_broker");cJSON_DeleteItemFromObjectCaseSensitive(store.cfg.get(),"candidate_tx");store.save();}
  prefix="iot/v1/"+store.id()+"/";
  auto ssid=str(store.cfg.get(),"wifi_ssid"),password=str(store.cfg.get(),"wifi_password");
  if(ssid.empty()){ssid=QA_WIFI_SSID;password=QA_WIFI_PASSWORD;}
  if(!ssid.empty())WiFi.begin(ssid.c_str(),password.c_str());
  configTime(0,0,"pool.ntp.org","time.google.com");
  if(HG_WITH_DHT)dht.begin();
  if(HG_WITH_OLED){Wire.begin(OLED_SDA_PIN,OLED_SCL_PIN);oledReady=oled.begin(0x3c,true);}
  Serial.printf("[IDENTITY] %s\n",store.id().c_str());Serial.println("[READY] Hold physical button 2s; USB: transport ble | transport softap | status");
}
void loop(){
  serialAndButton();
  if(provisioningStopping&&provisioningStopped)finishProvisioningCleanup();
  if(provisioning&&(hg::now()>=pairingUntil||(closeLocalAt&&hg::now()>=closeLocalAt)))closeProvisioning();
  if(xSemaphoreTake(stateMutex,pdMS_TO_TICKS(10))!=pdTRUE){delay(1);return;}
  if(switchBroker&&hg::now()>=retryAt&&!provisioning&&!provisioningStopping){stopMqtt();switchBroker=false;auto ssid=str(store.cfg.get(),"wifi_ssid");if(!ssid.empty()&&(wifiApply||WiFi.status()!=WL_CONNECTED)){WiFi.begin(ssid.c_str(),str(store.cfg.get(),"wifi_password").c_str());wifiApply=false;}retryAt=hg::now()+500;}
  if(candidate&&hg::now()>candidateUntil){stopMqtt();candidate=false;cJSON_DeleteItemFromObjectCaseSensitive(store.cfg.get(),"candidate_broker");cJSON_DeleteItemFromObjectCaseSensitive(store.cfg.get(),"candidate_tx");store.save();Serial.println("[BROKER] Candidate timeout; rollback");retryAt=hg::now()+500;}
  if(!provisioning&&!provisioningStopping&&!switchBroker&&hg::now()>=retryAt){
    if(mqtt&&!brokerConnected){stopMqtt();retryAt=hg::now()+backoff+esp_random()%501;backoff=min(backoff*2,60000UL);}
    else if(!mqtt)startMqtt();
  }
  // เมื่อหน้าต่าง local ปิดหรือ Wi-Fi หลุด ให้กลับเครือข่ายเดิมเองโดยไม่ต้องกด RESET
  static uint64_t wifiRetryAt=0;
  if(!provisioning&&!provisioningStopping&&!switchBroker&&WiFi.status()!=WL_CONNECTED){
    sessionLive=false;forceOff=true;
    if(hg::now()>=wifiRetryAt){
      auto ssid=str(store.cfg.get(),"wifi_ssid"),password=str(store.cfg.get(),"wifi_password");
      if(ssid.empty()){ssid=QA_WIFI_SSID;password=QA_WIFI_PASSWORD;}
      if(!ssid.empty())WiFi.begin(ssid.c_str(),password.c_str());
      wifiRetryAt=hg::now()+10000;
    }
  }
  if(brokerConnected)backoff=1000;
  if(!brokerConnected&&live.active)resetSessions();
  Packet packet;static uint64_t rateAt=0;static unsigned rate=0;
  while(xQueueReceive(inbox,&packet,0)==pdTRUE){
    if(hg::now()-rateAt>=1000){rateAt=hg::now();rate=0;}
    if(++rate>20||packet.generation!=networkGeneration){dropped++;continue;}
    if(strcmp(packet.suffix,"hello")==0)handleHello(std::string(packet.wire,packet.length));else handleCmd(std::string(packet.wire,packet.length));
  }
  ActResult result;while(xQueueReceive(actResults,&result,0)==pdTRUE)if(result.token==pendingToken){ack(pendingRequest,result.applied?"applied":"expired");pendingRequest.clear();pendingToken=0;state();}
  if(pendingToken&&hg::now()-pendingActAt>1000){forceOff=true;ack(pendingRequest,"internal_error");pendingToken=0;}
  if(live.active){
    if(hg::now()-live.started>=86400000||live.sent>=1048576||live.received>=1048576)resetSessions();
    else{
      if(relayVersion!=reportedVersion||hg::now()-stateAt>5000)state();
      if(hg::now()-presenceAt>5000){presenceAt=hg::now();auto b=object();put(b.get(),"type","presence");put(b.get(),"uptime_ms",std::to_string(hg::now()));publishBody("presence",b.get());}
      if(hg::now()-telemetryAt>10000){telemetryAt=hg::now();float t=NAN,h=NAN;if(HG_WITH_DHT){t=dht.readTemperature();h=dht.readHumidity();}bool valid=isfinite(t)&&isfinite(h)&&t>=-40&&t<=85&&h>=0&&h<=100;auto b=object();put(b.get(),"type","telemetry");put(b.get(),"uptime_ms",std::to_string(hg::now()));cJSON_AddBoolToObject(b.get(),"valid",valid);if(valid){cJSON_AddNumberToObject(b.get(),"temperature_c",t);cJSON_AddNumberToObject(b.get(),"humidity_pct",h);}else{cJSON_AddNullToObject(b.get(),"temperature_c");cJSON_AddNullToObject(b.get(),"humidity_pct");}publishBody("telemetry",b.get());}
    }
  }
  static uint64_t displayAt=0;if(oledReady&&hg::now()-displayAt>1000){displayAt=hg::now();oled.clearDisplay();oled.setTextSize(1);oled.setTextColor(SH110X_WHITE);oled.setCursor(0,0);oled.println("S3 HomeGuard DEV");oled.println(provisioning?"PAIRING OPEN":"Pair: hold button 2s");if(provisioning){oled.println(srpUser.c_str());oled.println(srpPassword.substr(0,16).c_str());oled.println(srpPassword.substr(16).c_str());}else{oled.printf("MQTT %d AUTH %d\n",brokerConnected.load(),sessionLive.load());oled.printf("R1 %s R2 %s\n",relay1?"ON":"OFF",relay2?"ON":"OFF");}oled.display();}
  xSemaphoreGive(stateMutex);delay(2);
}
