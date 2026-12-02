#if defined(CONFIG_IDF_TARGET_ESP32S3)
const int TRIG_PIN = 6;
const int ECHO_PIN = 7;
#elif defined(CONFIG_IDF_TARGET_ESP32)
const int TRIG_PIN = 25;
const int ECHO_PIN = 33;
#else
#error "Select ESP32S3 Dev Module or ESP32 Dev Module"
#endif

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  digitalWrite(TRIG_PIN, LOW);
}

void loop() {
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  unsigned long echoUs = pulseIn(ECHO_PIN, HIGH, 30000);

  if (echoUs == 0) {
    Serial.println("No echo");
  } else {
    float distanceCm = echoUs * 0.0343f / 2.0f;
    Serial.print(distanceCm, 1);
    Serial.println(" cm");
  }

  delay(250);
}
