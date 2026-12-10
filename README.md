# ESP32 Environment Monitor

Real-time classroom/room environment monitor built with **ESP32-S3**, **DHT22**, **MAX9814**, and **SSD1306 128×64 OLED**, paired with a web dashboard supporting sample telemetry, live USB Web Serial sync, and CSV session recording.

## Hardware Pinout
- **SSD1306 OLED (128×64, I2C `0x3C`)**: `SDA -> GPIO 8`, `SCL -> GPIO 9`
- **DHT22 (Temperature & Humidity)**: `DATA -> GPIO 4` (2000 ms poll)
- **MAX9814 Microphone**: `OUT -> GPIO 5` (12-bit ADC, `ADC_11db`)
- **Alert Output**: `GPIO 6` (`HIGH` when Peak-to-Peak ≥ 500)

## Project Structure
- `environment_live_web/environment_live_web.ino` — Synchronized ESP32 sketch (500 ms OLED + CSV serial telemetry)
- `website/` — Web dashboard (`index.html`, `styles.css`, `app.js`, `sample_data.csv`, `start_dashboard.bat`, `server.ps1`)
- `.github/workflows/deploy-pages.yml` — Automatically deploys `website/` to GitHub Pages on push to `main`

## Usage
1. Upload `environment_live_web/environment_live_web.ino` to your ESP32-S3 (`115200` baud, `USB CDC On Boot: Enabled`).
2. Open the deployed GitHub Pages link (or `http://localhost:8080` via `website/start_dashboard.bat`) in **Chrome** or **Edge**.
3. Explore built-in sample data scenarios, or click **Connect ESP32 (Serial)** to mirror live OLED readings and export recorded CSV data.
