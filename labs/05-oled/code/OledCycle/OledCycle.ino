#include <Wire.h>
#include <Adafruit_GFX.h>

#define USE_SH1106 1  // Set to 0 for SSD1306.

#if USE_SH1106
#include <Adafruit_SH110X.h>
Adafruit_SH1106G screen(128, 64, &Wire, -1);
const uint16_t TEXT_COLOR = SH110X_WHITE;
#else
#include <Adafruit_SSD1306.h>
Adafruit_SSD1306 screen(128, 64, &Wire, -1);
const uint16_t TEXT_COLOR = SSD1306_WHITE;
#endif

#if defined(CONFIG_IDF_TARGET_ESP32S3)
const int SDA_PIN = 8;
const int SCL_PIN = 9;
#elif defined(CONFIG_IDF_TARGET_ESP32)
const int SDA_PIN = 21;
const int SCL_PIN = 22;
#else
#error "Select ESP32S3 Dev Module or ESP32 Dev Module"
#endif

const uint8_t OLED_ADDRESS = 0x3C;
bool screenReady = false;

void showText(const char *text) {
  screen.clearDisplay();
  screen.setCursor(0, 0);
  screen.println(text);
  screen.display();
}

void setup() {
  Serial.begin(115200);
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.beginTransmission(OLED_ADDRESS);
  if (Wire.endTransmission() != 0) {
    Serial.println("OLED address did not respond.");
    return;
  }

#if USE_SH1106
  screenReady = screen.begin(OLED_ADDRESS);
#else
  screenReady = screen.begin(SSD1306_SWITCHCAPVCC, OLED_ADDRESS, true, false);
#endif

  if (!screenReady) {
    Serial.println("OLED initialization failed.");
    return;
  }

  screen.setTextSize(2);
  screen.setTextColor(TEXT_COLOR);
  showText("Hello!");
}

void loop() {
  if (!screenReady) {
    delay(1000);
    return;
  }

  showText("Hello!");
  delay(1500);
  screen.clearDisplay();
  screen.display();
  delay(700);
  showText("ESP32");
  delay(1500);
}
