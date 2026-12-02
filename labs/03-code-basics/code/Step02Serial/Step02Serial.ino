void setup() {
  Serial.begin(115200);
  Serial.println("Start");  // This line runs once after reset.
}

void loop() {
  Serial.println("Tick");
  delay(1000);
}
