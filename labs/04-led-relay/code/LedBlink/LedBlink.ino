#if defined(CONFIG_IDF_TARGET_ESP32S3)
const int LED_PIN = 5;
#elif defined(CONFIG_IDF_TARGET_ESP32)
const int LED_PIN = 16;
#else
#error "Select ESP32S3 Dev Module or ESP32 Dev Module"
#endif

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(1000);
  digitalWrite(LED_PIN, LOW);
  delay(1000);
}
