#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>

// =================================
// PIN CONFIGURATION
// =================================

// OLED
#define SDA_PIN 8
#define SCL_PIN 9
#define OLED_ADDRESS 0x3C

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64

// DHT22
#define DHTPIN 4
#define DHTTYPE DHT22

// MAX9814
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
// VARIABLES
// =================================

float temperature = NAN;
float humidity = NAN;

int soundPeakToPeak = 0;

unsigned long lastDHTRead = 0;

bool oledReady = false;

// =================================
// SETUP
// =================================

void setup() {

  Serial.begin(115200);

  // I2C initialization
  Wire.begin(SDA_PIN, SCL_PIN);

  // OLED initialization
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

  // DHT22 initialization
  dht.begin();

  // Microphone ADC configuration
  analogReadResolution(12);
  analogSetPinAttenuation(
    MIC_PIN,
    ADC_11db
  );

  delay(2000);

  Serial.println("ENVIRONMENT MONITOR STARTED");
}

// =================================
// MICROPHONE READING
// =================================

void readMicrophone() {

  int minValue = 4095;
  int maxValue = 0;

  // Collect microphone samples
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
}

// =================================
// SOUND CLASSIFICATION
// =================================

String getSoundStatus() {

  if (soundPeakToPeak < 220) {
    return "QUIET";
  }

  else if (soundPeakToPeak < 500) {
    return "MODERATE";
  }

  else {
    return "LOUD";
  }
}

// =================================
// OLED DISPLAY
// =================================

void updateOLED() {

  if (!oledReady) return;

  display.clearDisplay();

  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);

  // Heading
  display.setCursor(0, 0);
  display.println("ENVIRONMENT MONITOR");

  display.drawLine(0, 11, 127, 11, SSD1306_WHITE);

  // Temperature
  display.setCursor(0, 17);
  display.print("Temperature: ");

  if (isnan(temperature)) {
    display.println("--");
  } else {
    display.print(temperature, 1);
    display.println(" C");
  }

  // Humidity
  display.setCursor(0, 29);
  display.print("Humidity: ");

  if (isnan(humidity)) {
    display.println("--");
  } else {
    display.print(humidity, 1);
    display.println(" %");
  }

  // Sound
  display.setCursor(0, 41);
  display.print("Sound: ");
  display.println(getSoundStatus());

  display.setCursor(0, 53);
  display.print("Peak-to-Peak: ");
  display.println(soundPeakToPeak);

  display.display();
}

// =================================
// MAIN LOOP
// =================================

void loop() {

  // Read microphone
  readMicrophone();

  // Read DHT22 every 2 seconds
  if (millis() - lastDHTRead >= 2000 ||
      lastDHTRead == 0) {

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

  // Update OLED
  updateOLED();

  // Serial Monitor output
  Serial.println("--------------------------");

  Serial.print("Temperature: ");
  Serial.print(temperature);
  Serial.println(" C");

  Serial.print("Humidity: ");
  Serial.print(humidity);
  Serial.println(" %");

  Serial.print("Sound Peak-to-Peak: ");
  Serial.println(soundPeakToPeak);

  Serial.print("Sound Status: ");
  Serial.println(getSoundStatus());

  Serial.println("--------------------------");

  delay(200);
}