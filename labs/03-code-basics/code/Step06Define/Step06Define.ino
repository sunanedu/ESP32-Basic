#include <Arduino.h>
#define REPORT_AT 3

int count = 0;

void setup() {
  Serial.begin(115200);
  Serial.println("Start");  // This line runs once after reset.
  for (int i = 1; i <= 3; i++) {
    Serial.print("Ready ");
    Serial.println(i);
  }
}

void loop() {
  count = count + 1;
  Serial.println(count);
  if (count >= REPORT_AT) {
    Serial.println("Target reached");
  } else {
    Serial.println("Keep counting");
  }
  delay(1000);
}
