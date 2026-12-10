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

// =================================
// OBJECTS
// =================================
Adafruit_SSD1306 display(
  SCREEN_WIDTH,
  SCREEN_HEIGHT,
  &Wire,
  -1
);

DHT dht(DHTPIN, DHTTYPE);

// =================================
// DATA STRUCTURE: CIRCULAR BUFFER
// Stores the latest 20 sensor records.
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
// SENSOR VARIABLES
// =================================
float temperature = NAN;
float humidity = NAN;

int soundPeakToPeak = 0;

unsigned long lastDHTRead = 0;
unsigned long lastOLEDUpdate = 0;
unsigned long lastCSVLog = 0;

bool oledReady = false;

// =================================
// SETUP
// =================================
void setup() {
  Serial.begin(115200);

  Wire.begin(SDA_PIN, SCL_PIN);

  oledReady = display.begin(
    SSD1306_SWITCHCAPVCC,
    OLED_ADDRESS
  );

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
  pinMode(6, OUTPUT);
digitalWrite(6, LOW);
}

// =================================
// MICROPHONE READING
// =================================
void readMicrophone() {
  int minValue = 4095;
  int maxValue = 0;

  for (int i = 0; i < 100; i++) {
    int reading = analogRead(MIC_PIN);

    if (reading < minValue) {
      minValue = reading;
    }

    if (reading > maxValue) {
      maxValue = reading;
    }

    delayMicroseconds(1000);
  }

  soundPeakToPeak = maxValue - minValue;
  Serial.print("MIN: ");
Serial.print(minValue);

Serial.print(" MAX: ");
Serial.print(maxValue);

Serial.print(" P2P: ");
Serial.println(soundPeakToPeak);
}

// =================================
// BASIC SOUND LEVEL CLASSIFICATION
// These are starting thresholds, not
// calibrated sound-pressure levels.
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

// =================================
// STAGE 2: ENVIRONMENTAL RECOMMENDATION
// Demonstration thresholds; adjust after collecting
// readings in the actual classroom.
// =================================
const char* getRecommendation() {
  if (isnan(temperature) || isnan(humidity)) {
    return "Check sensor";
  }

  // Priority order: heat, humidity, then noise.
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
void addRecordToBuffer() {
  records[bufferWriteIndex].timeMs = millis();
  records[bufferWriteIndex].temperature = temperature;
  records[bufferWriteIndex].humidity = humidity;
  records[bufferWriteIndex].soundPeakToPeak = soundPeakToPeak;

  bufferWriteIndex = (bufferWriteIndex + 1) % BUFFER_SIZE;

  if (bufferCount < BUFFER_SIZE) {
    bufferCount++;
  }
}

// =================================
// ROLLING AVERAGE OF RECENT SOUND
// =================================
float getAverageRecentSound() {
  if (bufferCount == 0) {
    return 0;
  }

  long total = 0;

  for (int i = 0; i < bufferCount; i++) {
    total += records[i].soundPeakToPeak;
  }

  return (float)total / bufferCount;
}

// =================================
// OLED DISPLAY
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
// CSV DATA LOGGING
// =================================
void printCSVRecord() {
  Serial.print(millis());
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
// MAIN LOOP
// =================================
void loop() {
  // readMicrophone();
  //if (soundPeakToPeak >= 500) {
  // digitalWrite(6, HIGH);
///} else {
 // digitalWrite(6, LOW);
//}

  // DHT22 should not be read too frequently.
  if (millis() - lastDHTRead >= 2000 || lastDHTRead == 0) {
    float newTemp = dht.readTemperature();
    float newHumidity = dht.readHumidity();

    if (!isnan(newTemp)) {
      temperature = newTemp;
    }

    if (!isnan(newHumidity)) {
      humidity = newHumidity;
    }

    lastDHTRead = millis();
  }

  // Log one record every second.
  if (millis() - lastCSVLog >= 1000 || lastCSVLog == 0) {
    addRecordToBuffer();
    printCSVRecord();
    lastCSVLog = millis();
  }

  // Refresh OLED twice per second.
  if (millis() - lastOLEDUpdate >= 500 || lastOLEDUpdate == 0) {
    updateOLED();
    lastOLEDUpdate = millis();
  }

  delay(10);
}
