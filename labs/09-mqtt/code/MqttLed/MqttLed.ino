#include <WiFi.h>
#include <PubSubClient.h>

#if __has_include("secrets.h")
#include "secrets.h"
#else
#include "secrets.example.h"
#endif

#if defined(CONFIG_IDF_TARGET_ESP32S3)
const int LED_PIN = 5;
#elif defined(CONFIG_IDF_TARGET_ESP32)
const int LED_PIN = 16;
#else
#error "Select ESP32S3 Dev Module or ESP32 Dev Module"
#endif

WiFiClient network;
PubSubClient mqtt(network);
String commandTopic;
String stateTopic;
bool ledOn = false;

bool validGroup() {
  const char *allowed = "abcdefghijklmnopqrstuvwxyz0123456789-";
  const size_t length = strlen(GROUP_ID);
  return length >= 1 && length <= 32 && strspn(GROUP_ID, allowed) == length;
}

void publishState() {
  const char *state = ledOn ? "ON" : "OFF";
  if (mqtt.publish(stateTopic.c_str(), state)) {
    Serial.print("LED state: ");
    Serial.println(state);
  } else {
    Serial.println("Could not publish LED state.");
  }
}

void handleMessage(char *topic, byte *payload, unsigned int length) {
  if (commandTopic != topic) {
    return;
  }

  if (length == 2 && memcmp(payload, "ON", 2) == 0) {
    ledOn = true;
  } else if (length == 3 && memcmp(payload, "OFF", 3) == 0) {
    ledOn = false;
  } else if (!(length == 6 && memcmp(payload, "STATUS", 6) == 0)) {
    Serial.println("Unknown command. Use ON, OFF or STATUS.");
    return;
  }

  digitalWrite(LED_PIN, ledOn ? HIGH : LOW);
  publishState();
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  if (WIFI_SSID[0] == '\0' || !validGroup()) {
    return;
  }

  String baseTopic = String("esp32-basic/") + GROUP_ID + "/led/";
  commandTopic = baseTopic + "set";
  stateTopic = baseTopic + "state";
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  mqtt.setServer("broker.emqx.io", 1883);
  mqtt.setSocketTimeout(3);
  mqtt.setCallback(handleMessage);
}

void loop() {
  if (commandTopic.isEmpty()) {
    Serial.println("Set WIFI_SSID and GROUP_ID in secrets.h (1-32 lowercase letters, digits or dashes).");
    delay(3000);
    return;
  }

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Waiting for Wi-Fi");
    delay(1500);
    return;
  }

  if (!mqtt.connected()) {
    char clientId[19];
    const uint64_t chip = ESP.getEfuseMac();
    snprintf(clientId, sizeof(clientId), "board-%04X%08X",
             static_cast<unsigned int>(chip >> 32),
             static_cast<unsigned int>(chip));
    if (!mqtt.connect(clientId) || !mqtt.subscribe(commandTopic.c_str())) {
      Serial.print("MQTT connection or subscription failed. State: ");
      Serial.println(mqtt.state());
      mqtt.disconnect();
      delay(2000);
      return;
    }

    Serial.println("MQTT connected");
    Serial.println(commandTopic);
    Serial.println(stateTopic);
    publishState();
  }

  mqtt.loop();
}
