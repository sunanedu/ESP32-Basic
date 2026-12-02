#if defined(CONFIG_IDF_TARGET_ESP32S3)
const int RELAY_1 = 16;
const int RELAY_2 = 17;
#elif defined(CONFIG_IDF_TARGET_ESP32)
const int RELAY_1 = 26;
const int RELAY_2 = 27;
#else
#error "Select ESP32S3 Dev Module or ESP32 Dev Module"
#endif

const bool ACTIVE_LOW = true;
const int ON_LEVEL = ACTIVE_LOW ? LOW : HIGH;
const int OFF_LEVEL = ACTIVE_LOW ? HIGH : LOW;

void prepareRelay(int pin) {
  // Set the output level before enabling the GPIO output.
  pinMode(pin, INPUT);
  digitalWrite(pin, OFF_LEVEL);
  pinMode(pin, OUTPUT);
}

void pulseRelay(int pin, const char *name) {
  digitalWrite(pin, ON_LEVEL);
  Serial.print(name);
  Serial.println(" ON");
  delay(1500);

  digitalWrite(pin, OFF_LEVEL);
  Serial.print(name);
  Serial.println(" OFF");
  delay(800);
}

void setup() {
  Serial.begin(115200);
  prepareRelay(RELAY_1);
  prepareRelay(RELAY_2);
}

void loop() {
  pulseRelay(RELAY_1, "CH1");
  pulseRelay(RELAY_2, "CH2");
}
