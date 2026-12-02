#if defined(CONFIG_IDF_TARGET_ESP32S3)
const int BUTTON_PINS[] = {18, 10, 11};
#elif defined(CONFIG_IDF_TARGET_ESP32)
const int BUTTON_PINS[] = {18, 19, 23};
#else
#error "Select ESP32S3 Dev Module or ESP32 Dev Module"
#endif

const int BUTTON_COUNT = 1;  // Change to 2 or 3 after adding buttons.
static_assert(BUTTON_COUNT >= 1 && BUTTON_COUNT <= 3, "Use 1 to 3 buttons");

void setup() {
  Serial.begin(115200);

  for (int i = 0; i < BUTTON_COUNT; i++) {
    pinMode(BUTTON_PINS[i], INPUT_PULLUP);
  }
}

void loop() {
  for (int i = 0; i < BUTTON_COUNT; i++) {
    Serial.print("B");
    Serial.print(i + 1);
    Serial.print("=");

    if (digitalRead(BUTTON_PINS[i]) == LOW) {
      Serial.print("PRESSED ");
    } else {
      Serial.print("RELEASED ");
    }
  }

  Serial.println();
  delay(250);
}
