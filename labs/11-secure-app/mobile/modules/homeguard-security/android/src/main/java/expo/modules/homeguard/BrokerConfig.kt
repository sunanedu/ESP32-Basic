package expo.modules.homeguard

import com.google.gson.JsonObject
import java.security.KeyStore
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import javax.net.ssl.TrustManagerFactory

object BrokerConfig {
  fun validate(obj: JsonObject): JsonObject {
    val host = SecureCodec.string(obj,"host")
    require(host.length in 1..253 && host.matches(Regex("[a-zA-Z0-9][a-zA-Z0-9.-]*[a-zA-Z0-9]|[a-zA-Z0-9]"))) { "INVALID_HOST" }
    require(obj["port"].asInt in 1..65535) { "INVALID_PORT" }
    require(obj["transport"].asString in listOf("tls","wss")) { "TLS_REQUIRED" }
    require(obj["mode"].asString in listOf("public-lab","private"))
    if(obj["mode"].asString=="private") require(obj["username"]?.asString?.isNotBlank()==true && obj["password"]?.asString?.isNotBlank()==true) { "BROKER_CREDENTIALS_REQUIRED" }
    require(obj["path"].asString.matches(Regex("/[a-zA-Z0-9_./-]{0,128}")))
    require(obj["label"].asString.length in 1..60)
    require((obj["username"]?.asString ?: "").length <= 256 && (obj["password"]?.asString ?: "").length <= 1024)
    require((obj["ca"]?.asString ?: "").length <= 16000)
    if(host == "broker.emqx.io") require(obj["mode"].asString == "public-lab")
    trust(obj) // parse + validity check before persistence
    return obj
  }
  fun trust(obj: JsonObject): TrustManagerFactory {
    val factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
    val pem = obj["ca"]?.asString ?: ""
    if(pem.isBlank()) { factory.init(null as KeyStore?); return factory }
    val certs = CertificateFactory.getInstance("X.509").generateCertificates(pem.byteInputStream())
    require(certs.isNotEmpty() && certs.size <= 8)
    val store = KeyStore.getInstance(KeyStore.getDefaultType()).apply { load(null) }
    certs.forEachIndexed { i, cert -> (cert as X509Certificate).checkValidity(); store.setCertificateEntry("ca$i",cert) }
    factory.init(store); return factory
  }
}
