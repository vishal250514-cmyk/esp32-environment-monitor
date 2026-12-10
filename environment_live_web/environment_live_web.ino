#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>
#include <math.h>

// =================================
// PIN CONFIGURATION
// =================================
#define SDA_PIN 8
#define SCL_PIN 9
#define OLED_ADDRESS 0x3C

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64

#define DHTPIN 4
#define DHTTYPE DHT22

#define MIC_PIN 5
#define ALERT_PIN 6

// =================================
// TIMING (SYNCHRONIZED OLED + WEB)
// =================================
const unsigned long SYNC_INTERVAL_MS = 500;   // OLED & Serial snapshot every 500 ms
const unsigned long DHT_INTERVAL_MS  = 2000;  // DHT22 polled every 2000 ms
const unsigned long LOG_INTERVAL_MS  = 1000;  // Circular buffer updated every 1000 ms

// =================================
// OBJECTS
// =================================
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);
DHT dht(DHTPIN, DHTTYPE);

// =================================
// CIRCULAR BUFFER (LATEST 20 RECORDS)
// =================================
const int BUFFER_SIZE = 20;

struct SensorRecord {
  unsigned long timeMs;
  float temperature;
  float humidity;
  int soundPeakToPeak;
};

SensorRecord records[BUFFER_SIZE];
int bufferWriteIndex = 0;
int bufferCount = 0;

// =================================
// SENSOR STATE
// =================================
float temperature = NAN;
float humidity = NAN;
int soundPeakToPeak = 0;

unsigned long lastDHTRead = 0;
unsigned long lastSyncTick = 0;
unsigned long lastBufferInsert = 0;

bool oledReady = false;

// =================================
// MICROPHONE READING (MAX9814)
// Uses 4x oversampling + DC-centered mean absolute deviation
// over an isolated 45ms burst to eliminate single-sample ADC spikes
// and DHT22/OLED switching noise.
// =================================
void readMicrophone() {
  const int MIC_SAMPLES = 200;
  int samples[MIC_SAMPLES];
  long sum = 0;

  for (int i = 0; i < MIC_SAMPLES; i++) {
    int s = (analogRead(MIC_PIN) + analogRead(MIC_PIN) +
             analogRead(MIC_PIN) + analogRead(MIC_PIN)) >> 2;
    samples[i] = s;
    sum += s;
    delayMicroseconds(200);
  }

  int dcMean = (int)(sum / MIC_SAMPLES);
  long absDevSum = 0;
  for (int i = 0; i < MIC_SAMPLES; i++) {
    absDevSum += abs(samples[i] - dcMean);
  }

  // Convert mean absolute AC deviation to equivalent peak-to-peak
  int p2p = (int)((absDevSum * 314L) / (MIC_SAMPLES * 100L));
  if (p2p > 4095) p2p = 4095;
  soundPeakToPeak = p2p;
}

// =================================
// SOUND & ENVIRONMENTAL STATUS
// =================================
const char* getSoundStatus() {
  if (soundPeakToPeak < 220) {
    return "QUIET";
  } else if (soundPeakToPeak < 500) {
    return "MODERATE";
  } else {
    return "LOUD";
  }
}

const char* getRecommendation() {
  if (isnan(temperature) || isnan(humidity)) {
    return "Check sensor";
  }
  if (temperature >= 30.0) {
    return "Ventilate room";
  }
  if (humidity >= 70.0) {
    return "Check airflow";
  }
  if (soundPeakToPeak >= 500) {
    return "Reduce noise";
  }
  return "Conditions OK";
}

// =================================
// CIRCULAR BUFFER INSERT
// =================================
void addRecordToBuffer(unsigned long nowMs) {
  records[bufferWriteIndex].timeMs = nowMs;
  records[bufferWriteIndex].temperature = temperature;
  records[bufferWriteIndex].humidity = humidity;
  records[bufferWriteIndex].soundPeakToPeak = soundPeakToPeak;

  bufferWriteIndex = (bufferWriteIndex + 1) % BUFFER_SIZE;
  if (bufferCount < BUFFER_SIZE) {
    bufferCount++;
  }
}

// =================================
// OLED DISPLAY (SYNCHRONIZED SNAPSHOT)
// =================================
void updateOLED() {
  if (!oledReady) return;

  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);

  display.setCursor(0, 0);
  display.println("ENVIRONMENT MONITOR");
  display.drawLine(0, 11, 127, 11, SSD1306_WHITE);

  display.setCursor(0, 17);
  display.print("Temperature: ");
  if (isnan(temperature)) {
    display.println("--");
  } else {
    display.print(temperature, 1);
    display.println(" C");
  }

  display.setCursor(0, 29);
  display.print("Humidity: ");
  if (isnan(humidity)) {
    display.println("--");
  } else {
    display.print(humidity, 1);
    display.println(" %");
  }

  display.setCursor(0, 41);
  display.print("Sound: ");
  display.println(getSoundStatus());

  display.setCursor(0, 53);
  display.print("Advice: ");
  display.println(getRecommendation());

  display.display();
}

// =================================
// CSV TELEMETRY (SAME VALUES AS OLED)
// =================================
void printCSVRecord(unsigned long nowMs) {
  Serial.print(nowMs);
  Serial.print(",");

  if (isnan(temperature)) {
    Serial.print("NA");
  } else {
    Serial.print(temperature, 1);
  }
  Serial.print(",");

  if (isnan(humidity)) {
    Serial.print("NA");
  } else {
    Serial.print(humidity, 1);
  }
  Serial.print(",");

  Serial.print(soundPeakToPeak);
  Serial.print(",");
  Serial.print(getSoundStatus());
  Serial.print(",");
  Serial.print(bufferCount);
  Serial.print(",");
  Serial.println(getRecommendation());
}

// =================================
// SETUP
// =================================
void setup() {
  Serial.begin(115200);
  delay(500);

  pinMode(ALERT_PIN, OUTPUT);
  digitalWrite(ALERT_PIN, LOW);

  Wire.begin(SDA_PIN, SCL_PIN);
  oledReady = display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDRESS);

  if (oledReady) {
    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    display.setTextSize(1);
    display.setCursor(0, 0);
    display.println("ENVIRONMENT MONITOR");
    display.println("--------------------");
    display.println("Starting sensors...");
    display.display();
  } else {
    Serial.println("OLED initialization failed!");
  }

  dht.begin();
  analogReadResolution(12);
  analogSetPinAttenuation(MIC_PIN, ADC_11db);

  delay(2000);

  Serial.println("ENVIRONMENT MONITOR STARTED");
  Serial.println("time_ms,temp_c,humidity_pct,sound_p2p,sound_status,buffer_count,recommendation");
  lastSyncTick = millis();
}

// =================================
// MAIN LOOP
// =================================
void loop() {
  unsigned long nowMs = millis();

  if (nowMs - lastSyncTick >= SYNC_INTERVAL_MS) {
    lastSyncTick = nowMs;

    // 1. Read microphone using 4x oversampling + DC-centered AC deviation
    readMicrophone();

    // 2. Poll DHT22 at safe 2s cadence
    if (nowMs - lastDHTRead >= DHT_INTERVAL_MS || lastDHTRead == 0) {
      float newTemp = dht.readTemperature();
      float newHumidity = dht.readHumidity();

      if (!isnan(newTemp)) {
        temperature = newTemp;
      }
      if (!isnan(newHumidity)) {
        humidity = newHumidity;
      }
      lastDHTRead = nowMs;
    }

    // 3. Update GPIO 6 hardware alert output
    digitalWrite(ALERT_PIN, soundPeakToPeak >= 500 ? HIGH : LOW);

    // 4. Push into circular buffer every 1s
    if (nowMs - lastBufferInsert >= LOG_INTERVAL_MS || lastBufferInsert == 0) {
      addRecordToBuffer(nowMs);
      lastBufferInsert = nowMs;
    }

    // 5. Render OLED & send exact same snapshot over Serial
    updateOLED();
    printCSVRecord(nowMs);
  }

  delay(10);
}
