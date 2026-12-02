int count = 0;

void setup() {
  Serial.begin(115200);
  Serial.println("Start");  // This line runs once after reset.
}

void loop() {
  count = count + 1;
  Serial.println(count);
  if (count >= 3) {
    Serial.println("Target reached");
  } else {
    Serial.println("Keep counting");
  }
  delay(1000);
}
