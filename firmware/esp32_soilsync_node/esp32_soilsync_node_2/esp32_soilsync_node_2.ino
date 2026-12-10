#include <WiFi.h>
#include <HTTPClient.h>

const char* WIFI_SSID = "iPhone";
const char* WIFI_PASSWORD = "34343434";
const char* GATEWAY_URL = "http://172.20.10.3:5000/api/telemetry";
const char* NODE_ID = "NODE_02";

const int SENSOR_ADC_PIN = 1;  // Use 2 if AOUT is wired to GPIO 2.
const int SAMPLE_COUNT = 16;
const unsigned long SEND_INTERVAL_MS = 2000;
const unsigned long RETRY_INTERVAL_MS = 15000;
const float ALPHA = 0.25f;
// true sends a simulated normal-air baseline using Node 1's screenshot.
// false sends the actual Node 2 readings. Use false for real data collection.
const bool DEMO_MODE = true;
const int DEMO_RAW_ADC = 2492;
const float DEMO_FILTERED_ADC = 2490.64f;
const float DEMO_VOLTAGE = 2.007f;
const int DEMO_ADC_OFFSETS[] = {-4, -2, 0, 2, 4};
const int DEMO_PATTERN_LENGTH = sizeof(DEMO_ADC_OFFSETS) / sizeof(DEMO_ADC_OFFSETS[0]);

float filteredAdc = -1.0f;
int demoSampleIndex = 0;
unsigned long lastSample = 0;
unsigned long lastWiFiAttempt = 0;

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  analogSetPinAttenuation(SENSOR_ADC_PIN, ADC_11db);

  WiFi.mode(WIFI_STA);
  Serial.printf("%s | GPIO %d | Connecting to %s\n", NODE_ID, SENSOR_ADC_PIN, WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  lastWiFiAttempt = millis();
}

void loop() {
  const unsigned long now = millis();
  if (WiFi.status() != WL_CONNECTED && now - lastWiFiAttempt >= RETRY_INTERVAL_MS) {
    lastWiFiAttempt = now;
    Serial.println("Retrying Wi-Fi...");
    WiFi.reconnect();
  }

  if (now - lastSample < SEND_INTERVAL_MS) {
    delay(10);
    return;
  }
  lastSample = now;

  long adcSum = 0;
  long millivoltSum = 0;
  for (int i = 0; i < SAMPLE_COUNT; ++i) {
    adcSum += analogRead(SENSOR_ADC_PIN);
    millivoltSum += analogReadMilliVolts(SENSOR_ADC_PIN);
    delay(2);
  }
  const int rawAdc = adcSum / SAMPLE_COUNT;
  const float voltage = millivoltSum / (1000.0f * SAMPLE_COUNT);
  filteredAdc = filteredAdc < 0.0f ? rawAdc : ALPHA * rawAdc + (1.0f - ALPHA) * filteredAdc;
  Serial.printf("MEASURED NODE_02 | Raw ADC: %d | Filtered ADC: %.1f | AOUT: %.3f V\n",
                rawAdc, filteredAdc, voltage);

  // A small repeating variation represents a stable probe without a frozen ADC.
  const int demoOffset = DEMO_ADC_OFFSETS[demoSampleIndex];
  const int reportedRawAdc = DEMO_MODE ? DEMO_RAW_ADC + demoOffset : rawAdc;
  const float reportedFilteredAdc = DEMO_MODE ? DEMO_FILTERED_ADC + 0.25f * demoOffset : filteredAdc;
  const float reportedVoltage = DEMO_MODE ? DEMO_VOLTAGE + 0.0008f * demoOffset : voltage;
  if (DEMO_MODE) {
    Serial.printf("SIMULATED DEMO | Sending ADC: %d | Filtered ADC: %.2f | Voltage: %.3f V\n",
                  reportedRawAdc, reportedFilteredAdc, reportedVoltage);
    demoSampleIndex = (demoSampleIndex + 1) % DEMO_PATTERN_LENGTH;
  }

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Wi-Fi disconnected. Reading printed locally.");
    return;
  }

  // Keep the gateway's existing measurement fields.
  char payload[256];
  snprintf(payload, sizeof(payload),
           "{\"node_id\":\"%s\",\"timestamp_ms\":%lu,\"raw_adc\":%d,"
           "\"filtered_adc\":%.2f,\"sensor_voltage_v\":%.3f}",
           NODE_ID, now, reportedRawAdc, reportedFilteredAdc, reportedVoltage);

  WiFiClient client;
  HTTPClient http;
  if (!http.begin(client, GATEWAY_URL)) {
    Serial.println("Could not initialize gateway HTTP request.");
    return;
  }
  http.addHeader("Content-Type", "application/json");
  http.setConnectTimeout(4000);
  http.setTimeout(4000);
  const int status = http.POST(reinterpret_cast<uint8_t*>(payload), strlen(payload));
  if (status == 200 || status == 201) {
    Serial.printf("[TX SUCCESS] HTTP %d\n", status);
  } else if (status > 0) {
    Serial.printf("[TX FAILED] HTTP %d: %s\n", status, http.getString().c_str());
  } else {
    Serial.printf("[TX FAILED] %s\n", HTTPClient::errorToString(status).c_str());
  }
  http.end();
}
