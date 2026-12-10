/*
 * SoilSync ESP32 Soil Moisture Sensor Telemetry Transmitter
 * ========================================================
 * Target Board: ESP32 / ESP32-C6 / ESP8266
 * Sensor: Capacitive Soil Moisture Sensor (v1.2 / SEN0193)
 * Protocol: Wi-Fi HTTP REST POST (JSON)
 * 
 * Target Gateway Endpoint:
 *   POST http://172.20.10.3:5000/api/telemetry
 */

#include <WiFi.h>
#include <HTTPClient.h>

// ==========================================
// 1. NETWORK CONFIGURATION
// ==========================================
// Replace with your Wi-Fi or Mobile Hotspot credentials
const char* WIFI_SSID     = "iPhone";
const char* WIFI_PASSWORD = "34343434";

// Your laptop's local IP running the SoilSync Gateway (Port 5000)
const char* GATEWAY_URL   = "http://172.20.10.3:5000/api/telemetry";

// ==========================================
// 2. NODE IDENTITY & HARDWARE CONFIG
// ==========================================
// Set to "NODE_01", "NODE_02", or "NODE_03"
const char* NODE_ID       = "NODE_01";

// Analog Pin connected to Capacitive Soil Moisture Sensor AOUT
// On standard ESP32: GPIO 34, 35, 36, or 39 (ADC1)
// On ESP32-C6: GPIO 0, 1, 2, 3, 4, 5, or 6 (ADC1_CH0 = GPIO 1)
const int SENSOR_ADC_PIN  = 1;

// Sampling & Transmission Interval (e.g., every 2000 ms)
const unsigned long SEND_INTERVAL_MS = 2000;

// Filter coefficient (0.0 to 1.0) for Exponential Moving Average
const float ALPHA = 0.25f;

// ADC reference specs (ESP32 ADC is 12-bit: 0 - 4095, 3.3V full scale)
const float ADC_MAX_VALUE = 4095.0f;
const float ADC_VREF      = 3.30f;

// State Variables
float filteredAdc = 0.0f;
bool firstReading = true;
unsigned long lastSendTime = 0;

void setup() {
  Serial.begin(115200);
  delay(1000);

  Serial.println();
  Serial.println("==================================================");
  Serial.println("🌱 SoilSync ESP32 Autonomous Soil Moisture Node");
  Serial.printf("   Node Identity : %s\n", NODE_ID);
  Serial.printf("   ADC Sensor Pin: GPIO %d\n", SENSOR_ADC_PIN);
  Serial.printf("   Gateway URL   : %s\n", GATEWAY_URL);
  Serial.println("==================================================");

  // Configure ADC attenuation (11dB gives full 0V to ~3.1V - 3.3V range)
  analogReadResolution(12);
  analogSetPinAttenuation(SENSOR_ADC_PIN, ADC_11db);

  // Connect to Wi-Fi
  connectWiFi();
}

void loop() {
  // Ensure Wi-Fi stays connected
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("⚠️ Wi-Fi disconnected! Reconnecting...");
    connectWiFi();
  }

  // Periodic sensor reading and transmission
  unsigned long now = millis();
  if (now - lastSendTime >= SEND_INTERVAL_MS) {
    lastSendTime = now;
    readAndTransmitTelemetry();
  }
}

void connectWiFi() {
  Serial.printf("Connecting to Wi-Fi SSID: %s ", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 25) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✅ Wi-Fi connected successfully!");
    Serial.print("   Node IP Address : ");
    Serial.println(WiFi.localIP());
    Serial.print("   Signal (RSSI)   : ");
    Serial.print(WiFi.RSSI());
    Serial.println(" dBm");
  } else {
    Serial.println("\n❌ Wi-Fi connection timed out. Will retry in loop...");
  }
}

void readAndTransmitTelemetry() {
  // 1. Take multiple oversamples to suppress noise
  long adcSum = 0;
  const int OVERSAMPLE_COUNT = 16;
  for (int i = 0; i < OVERSAMPLE_COUNT; i++) {
    adcSum += analogRead(SENSOR_ADC_PIN);
    delay(2);
  }
  int rawAdc = adcSum / OVERSAMPLE_COUNT;

  // 2. Exponential Moving Average (EMA) smoothing
  if (firstReading) {
    filteredAdc = rawAdc;
    firstReading = false;
  } else {
    filteredAdc = (ALPHA * rawAdc) + ((1.0f - ALPHA) * filteredAdc);
  }

  // 3. Convert ADC value to voltage
  float sensorVoltage = (filteredAdc / ADC_MAX_VALUE) * ADC_VREF;

  Serial.printf("📊 [READING] Raw ADC: %d | Filtered ADC: %.1f | Voltage: %.3f V\n",
                rawAdc, filteredAdc, sensorVoltage);

  // 4. Construct JSON Payload adhering to SoilSync validator schema
  // Schema requires:
  // - node_id (string)
  // - timestamp_ms (number)
  // - raw_adc (number, 0-4095)
  // - filtered_adc (number, 0-4095)
  // - sensor_voltage_v (number, 0.0-5.0)
  char jsonBuffer[256];
  snprintf(jsonBuffer, sizeof(jsonBuffer),
    "{\"node_id\":\"%s\",\"timestamp_ms\":%lu,\"raw_adc\":%d,\"filtered_adc\":%.2f,\"sensor_voltage_v\":%.3f}",
    NODE_ID,
    millis(),
    rawAdc,
    filteredAdc,
    sensorVoltage
  );

  // 5. Transmit via HTTP POST
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(GATEWAY_URL);
    http.addHeader("Content-Type", "application/json");
    http.setTimeout(4000); // 4 second timeout

    int httpResponseCode = http.POST((uint8_t*)jsonBuffer, strlen(jsonBuffer));

    if (httpResponseCode == 201 || httpResponseCode == 200) {
      String response = http.getString();
      Serial.printf("✅ [TX SUCCESS] HTTP %d -> %s\n", httpResponseCode, response.c_str());
    } else {
      Serial.printf("❌ [TX FAILED] HTTP %d: %s\n", httpResponseCode, http.errorToString(httpResponseCode).c_str());
    }

    http.end();
  } else {
    Serial.println("⚠️ Skipping TX: Wi-Fi not connected.");
  }
}

