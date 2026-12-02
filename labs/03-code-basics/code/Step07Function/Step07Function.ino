#include <Arduino.h>
#define REPORT_AT 5

int count = 0;

void printCount(int value) {
  Serial.println(value);

  if (value >= REPORT_AT) {
    Serial.println("Target reached");
  } else {
    Serial.println("Keep counting");
  }
}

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
  printCount(count);
  delay(1000);
}
