#pragma once
#define JSMN_STATIC
#define JSMN_PARENT_LINKS
#define JSMN_STRICT
#include "jsmn.h"
#include <Arduino.h>
#include <cJSON.h>
#include <mbedtls/base64.h>
#include <mbedtls/gcm.h>
#include <mbedtls/hkdf.h>
#include <mbedtls/md.h>
#include <mbedtls/platform_util.h>
#include <esp_random.h>
#include <esp_timer.h>
#include <memory>
#include <new>
#include <string>
#include <vector>
#include <limits>

namespace hg {
using Json=std::unique_ptr<cJSON,decltype(&cJSON_Delete)>;
inline Json object(){return Json(cJSON_CreateObject(),cJSON_Delete);}
inline cJSON* get(cJSON* obj,const char* key){return cJSON_GetObjectItemCaseSensitive(obj,key);}
inline std::string str(cJSON* obj,const char* key){auto v=get(obj,key);return cJSON_IsString(v)&&v->valuestring ? v->valuestring : "";}
inline void put(cJSON* obj,const char* key,const std::string& value){cJSON_AddStringToObject(obj,key,value.c_str());}
inline std::string dump(cJSON* obj){char* data=cJSON_PrintUnformatted(obj);if(!data)return "";std::string s(data);cJSON_free(data);return s;}
inline uint64_t now(){return static_cast<uint64_t>(esp_timer_get_time()/1000);}
inline bool utf8(const char* text,size_t n){
  for(size_t i=0;i<n;){
    uint8_t a=static_cast<uint8_t>(text[i++]);if(a<0x80)continue;
    int more=a>=0xc2&&a<=0xdf?1:a>=0xe0&&a<=0xef?2:a>=0xf0&&a<=0xf4?3:-1;
    if(more<0||i+more>n)return false;
    uint8_t b=static_cast<uint8_t>(text[i]);
    if((a==0xe0&&b<0xa0)||(a==0xed&&b>=0xa0)||(a==0xf0&&b<0x90)||(a==0xf4&&b>=0x90))return false;
    while(more--)if((static_cast<uint8_t>(text[i++])&0xc0)!=0x80)return false;
  }return true;
}
inline bool numberToken(const std::string& s){
  if(s=="true"||s=="false"||s=="null")return true;
  size_t i=0;if(i<s.size()&&s[i]=='-')i++;
  if(i==s.size())return false;
  if(s[i]=='0')i++;else{if(s[i]<'1'||s[i]>'9')return false;while(i<s.size()&&isdigit(static_cast<unsigned char>(s[i])))i++;}
  if(i<s.size()&&s[i]=='.'){size_t begin=++i;while(i<s.size()&&isdigit(static_cast<unsigned char>(s[i])))i++;if(i==begin)return false;}
  if(i<s.size()&&(s[i]=='e'||s[i]=='E')){i++;if(i<s.size()&&(s[i]=='+'||s[i]=='-'))i++;size_t begin=i;while(i<s.size()&&isdigit(static_cast<unsigned char>(s[i])))i++;if(i==begin)return false;}
  return i==s.size();
}
inline bool unique(cJSON* obj,int depth=0){
  if(depth>5)return false;
  if(!cJSON_IsObject(obj)&&!cJSON_IsArray(obj))return true;
  int count=0;
  for(cJSON* item=obj->child;item;item=item->next){
    if(++count>32)return false;
    if(cJSON_IsObject(obj)){
      if(!item->string||strlen(item->string)>64)return false;
      for(cJSON* prev=obj->child;prev!=item;prev=prev->next)if(strcmp(prev->string,item->string)==0)return false;
    }
    if(!unique(item,depth+1))return false;
  }return true;
}
inline Json parse(const std::string& raw,size_t max=2048){
  Json invalid(nullptr,cJSON_Delete);
  if(raw.empty()||raw.size()>max||!utf8(raw.data(),raw.size()))return invalid;
  jsmn_parser parser;jsmn_init(&parser);auto tokens=std::unique_ptr<jsmntok_t[]>(new(std::nothrow) jsmntok_t[192]);if(!tokens)return invalid;
  int count=jsmn_parse(&parser,raw.data(),raw.size(),tokens.get(),192);
  if(count<=0||tokens[0].type!=JSMN_OBJECT)return invalid;
  for(int i=0;i<count;i++){
    int depth=0;for(int parent=tokens[i].parent;parent>=0;parent=tokens[parent].parent)if(++depth>10)return invalid;
    if(tokens[i].type==JSMN_STRING){
      std::string value=raw.substr(tokens[i].start,tokens[i].end-tokens[i].start);
      if(value.find("\\u0000")!=std::string::npos)return invalid;
    }
    if(tokens[i].type==JSMN_PRIMITIVE&&!numberToken(raw.substr(tokens[i].start,tokens[i].end-tokens[i].start)))return invalid;
  }
  for(size_t i=tokens[0].end;i<raw.size();i++)if(!isspace(static_cast<unsigned char>(raw[i])))return invalid;
  auto result=Json(cJSON_ParseWithLength(raw.c_str(),raw.size()+1),cJSON_Delete);
  if(!result||!unique(result.get()))return invalid;
  return result;
}
inline bool decimal(const std::string& s,uint64_t& output){
  if(s.empty()||s.size()>20||(s.size()>1&&s[0]=='0'))return false;
  uint64_t n=0;for(char c:s){if(c<'0'||c>'9'||n>(UINT64_MAX-static_cast<unsigned>(c-'0'))/10)return false;n=n*10+(c-'0');}
  output=n;return true;
}
inline std::string hex(const uint8_t* data,size_t n){constexpr char digits[]="0123456789abcdef";std::string out;out.reserve(n*2);for(size_t i=0;i<n;i++){out+=digits[data[i]>>4];out+=digits[data[i]&15];}return out;}
inline bool unhex(const std::string& s,uint8_t* out,size_t n){if(s.size()!=n*2)return false;for(size_t i=0;i<n;i++){unsigned value=0;for(int j=0;j<2;j++){char c=s[i*2+j];if(c>='0'&&c<='9')value=value*16+c-'0';else if(c>='a'&&c<='f')value=value*16+c-'a'+10;else return false;}out[i]=value;}return true;}
inline std::string uuid(){uint8_t bytes[16];esp_fill_random(bytes,16);bytes[6]=(bytes[6]&15)|0x40;bytes[8]=(bytes[8]&63)|0x80;auto s=hex(bytes,16);return s.substr(0,8)+"-"+s.substr(8,4)+"-"+s.substr(12,4)+"-"+s.substr(16,4)+"-"+s.substr(20);}
inline bool uuidBytes(const std::string& s,uint8_t* bytes){if(s.size()!=36||s[8]!='-'||s[13]!='-'||s[18]!='-'||s[23]!='-')return false;std::string raw;for(char c:s)if(c!='-')raw+=c;return unhex(raw,bytes,16)&&(bytes[6]>>4)==4&&(bytes[8]&0xc0)==0x80;}
inline std::string b64(const uint8_t* data,size_t n){std::string s(((n+2)/3)*4+1,'\0');size_t len=0;if(mbedtls_base64_encode(reinterpret_cast<unsigned char*>(&s[0]),s.size(),&len,data,n)!=0)return "";s.resize(len);return s;}
inline bool un64(const std::string& s,std::vector<uint8_t>& out,size_t max){if(s.size()>((max+2)/3)*4)return false;out.resize(max+1);size_t len=0;if(mbedtls_base64_decode(out.data(),out.size(),&len,reinterpret_cast<const unsigned char*>(s.data()),s.size())!=0)return false;out.resize(len);return len<=max&&b64(out.data(),len)==s;}
inline bool derive(const uint8_t* root,const uint8_t* salt,const std::string& phase,const char* direction,uint8_t* key){std::string info="secure-iot/v1/"+phase+"/"+direction;return mbedtls_hkdf(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256),salt,16,root,32,reinterpret_cast<const uint8_t*>(info.data()),info.size(),key,32)==0;}
inline std::string proof(const uint8_t* key,const std::string& tx,const std::string& id){std::string input="homeguard/provision/v1|"+tx+"|"+id;uint8_t digest[32];if(mbedtls_md_hmac(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256),key,32,reinterpret_cast<const uint8_t*>(input.data()),input.size(),digest)!=0)return "";auto out=b64(digest,32);mbedtls_platform_zeroize(digest,32);return out;}
constexpr char ZERO_SID[]="00000000000000000000000000000000";
inline void nonce(uint64_t seq,uint8_t* bytes){memset(bytes,0,12);for(int i=0;i<8;i++)bytes[11-i]=static_cast<uint8_t>(seq>>(i*8));}
inline std::string aad(uint32_t kid,const std::string& sid,uint64_t seq,const std::string& topic){return "v1|"+std::to_string(kid)+"|"+sid+"|"+std::to_string(seq)+"|"+topic;}
inline std::string seal(const uint8_t* key,uint32_t kid,const std::string& sid,uint64_t seq,const std::string& topic,cJSON* body){
  std::string plain=dump(body);if(plain.size()>1024)return "";
  uint8_t iv[12],tag[16];if(sid==ZERO_SID)esp_fill_random(iv,12);else nonce(seq,iv);
  std::string extra=aad(kid,sid,seq,topic);std::vector<uint8_t> ct(plain.size());
  mbedtls_gcm_context gcm;mbedtls_gcm_init(&gcm);
  int rc=mbedtls_gcm_setkey(&gcm,MBEDTLS_CIPHER_ID_AES,key,256);
  if(rc==0)rc=mbedtls_gcm_crypt_and_tag(&gcm,MBEDTLS_GCM_ENCRYPT,plain.size(),iv,12,reinterpret_cast<const uint8_t*>(extra.data()),extra.size(),reinterpret_cast<const uint8_t*>(plain.data()),ct.data(),16,tag);
  mbedtls_gcm_free(&gcm);mbedtls_platform_zeroize(&plain[0],plain.size());if(rc!=0)return "";
  auto obj=object();cJSON_AddNumberToObject(obj.get(),"v",1);cJSON_AddNumberToObject(obj.get(),"kid",kid);put(obj.get(),"sid",sid);put(obj.get(),"seq",std::to_string(seq));put(obj.get(),"nonce",b64(iv,12));put(obj.get(),"ct",b64(ct.data(),ct.size()));put(obj.get(),"tag",b64(tag,16));return dump(obj.get());
}
inline Json open(const uint8_t* key,uint32_t kid,const std::string& sid,const std::string& topic,const std::string& wire,uint64_t& seq){
  Json bad(nullptr,cJSON_Delete);auto obj=parse(wire);if(!obj)return bad;
  const char* fields[]={"v","kid","sid","seq","nonce","ct","tag"};if(cJSON_GetArraySize(obj.get())!=7)return bad;
  for(auto name:fields)if(!get(obj.get(),name))return bad;
  jsmn_parser parser;jsmn_init(&parser);auto tokens=std::unique_ptr<jsmntok_t[]>(new(std::nothrow) jsmntok_t[192]);if(!tokens)return bad;int count=jsmn_parse(&parser,wire.data(),wire.size(),tokens.get(),192);
  for(int i=1;i+1<count;i++)if(tokens[i].parent==0&&tokens[i].type==JSMN_STRING){
    auto name=wire.substr(tokens[i].start,tokens[i].end-tokens[i].start);
    bool allowed=false;for(auto field:fields)if(name==field)allowed=true;if(!allowed)return bad;
    if(name=="v"||name=="kid"){auto expected=name=="v"?"1":std::to_string(kid);if(tokens[i+1].type!=JSMN_PRIMITIVE||wire.substr(tokens[i+1].start,tokens[i+1].end-tokens[i+1].start)!=expected)return bad;}
  }
  auto v=get(obj.get(),"v"),k=get(obj.get(),"kid");if(!cJSON_IsNumber(v)||v->valuedouble!=1||!cJSON_IsNumber(k)||k->valuedouble!=kid||str(obj.get(),"sid")!=sid||!decimal(str(obj.get(),"seq"),seq))return bad;
  if(sid==ZERO_SID&&seq!=0)return bad;
  std::vector<uint8_t> iv,ct,tag;
  if(!un64(str(obj.get(),"nonce"),iv,12)||iv.size()!=12||!un64(str(obj.get(),"tag"),tag,16)||tag.size()!=16||!un64(str(obj.get(),"ct"),ct,1024))return bad;
  if(sid!=ZERO_SID){uint8_t expected[12];nonce(seq,expected);if(memcmp(expected,iv.data(),12)!=0)return bad;}
  auto extra=aad(kid,sid,seq,topic);std::vector<uint8_t> plain(ct.size()+1);
  mbedtls_gcm_context gcm;mbedtls_gcm_init(&gcm);int rc=mbedtls_gcm_setkey(&gcm,MBEDTLS_CIPHER_ID_AES,key,256);
  if(rc==0)rc=mbedtls_gcm_auth_decrypt(&gcm,ct.size(),iv.data(),12,reinterpret_cast<const uint8_t*>(extra.data()),extra.size(),tag.data(),16,ct.data(),plain.data());
  mbedtls_gcm_free(&gcm);if(rc!=0)return bad;
  auto result=parse(std::string(reinterpret_cast<char*>(plain.data()),ct.size()),1024);mbedtls_platform_zeroize(plain.data(),plain.size());return result;
}
}
