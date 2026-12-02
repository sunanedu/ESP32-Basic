#pragma once
#include "HgWire.h"
#include <Preferences.h>
#include <esp_crt_bundle.h>

namespace hg {
// สำหรับ development board เท่านั้น: Preferences ยังไม่ใช่ encrypted NVS
struct Store {
  Preferences nvs;
  Json cfg{nullptr,cJSON_Delete};
  bool begin(){
    if(!nvs.begin("homeguard",false))return false;
    String saved=nvs.getString("config","");
    cfg=parse(saved.c_str(),16384);
    if(!cfg){cfg=object();put(cfg.get(),"device_id",uuid());if(!save())return false;}
    uint8_t id[16];return uuidBytes(str(cfg.get(),"device_id"),id);
  }
  bool save(){auto raw=dump(cfg.get());return !raw.empty()&&raw.size()<=16384&&nvs.putString("config",raw.c_str())==raw.size();}
  std::string id(){return str(cfg.get(),"device_id");}
  bool paired(){std::vector<uint8_t> r;bool ok=un64(str(cfg.get(),"root_key"),r,32)&&r.size()==32;if(!r.empty())mbedtls_platform_zeroize(r.data(),r.size());return ok;}
  bool root(uint8_t* key){std::vector<uint8_t> r;if(!un64(str(cfg.get(),"root_key"),r,32)||r.size()!=32)return false;memcpy(key,r.data(),32);mbedtls_platform_zeroize(r.data(),r.size());return true;}
  uint32_t kid(){auto k=get(cfg.get(),"kid");return cJSON_IsNumber(k)&&k->valuedouble==1?1:0;}
  bool reserveBootstrap(){
    uint64_t count=0;decimal(str(cfg.get(),"bootstrap_reserved"),count);
    if(count>=1048576)return false;
    cJSON_DeleteItemFromObjectCaseSensitive(cfg.get(),"bootstrap_reserved");put(cfg.get(),"bootstrap_reserved",std::to_string(count+64));return save();
  }
  void revoke(){
    auto fresh=object();put(fresh.get(),"device_id",id());
    auto old=std::move(cfg);cfg=std::move(fresh);if(!save())cfg=std::move(old);
  }
};
inline bool validBroker(cJSON* b){
  if(!cJSON_IsObject(b))return false;
  auto host=str(b,"host"),transport=str(b,"transport"),mode=str(b,"mode"),ca=str(b,"ca"),path=str(b,"path");
  if(host.empty()||host.size()>253||host.front()=='.'||host.back()=='.')return false;
  for(char c:host)if(!isalnum(static_cast<unsigned char>(c))&&c!='.'&&c!='-')return false;
  auto port=get(b,"port");if(!cJSON_IsNumber(port)||port->valuedouble<1||port->valuedouble>65535||floor(port->valuedouble)!=port->valuedouble)return false;
  if(transport!="tls"&&transport!="wss")return false;
  if(mode!="public-lab"&&mode!="private")return false;
  if(host=="broker.emqx.io"&&mode!="public-lab")return false;
  if(mode=="private"&&(str(b,"username").empty()||str(b,"password").empty()))return false;
  if(str(b,"username").size()>256||str(b,"password").size()>1024||ca.size()>6000)return false;
  if(!ca.empty()&&ca.find("-----BEGIN CERTIFICATE-----")==std::string::npos)return false;
  if(path.empty()||path.front()!='/'||path.size()>129)return false;
  for(char c:path)if(!isalnum(static_cast<unsigned char>(c))&&c!='/'&&c!='_'&&c!='.'&&c!='-')return false;
  return true;
}
}
