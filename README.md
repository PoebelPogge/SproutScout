# SproutScout 🌱

**SproutScout** is a lightweight, smart plant monitoring and scouting system designed to keep your indoor plants and garden thriving. Built for microcontroller platforms (such as ESP32 / ESP8266), SproutScout continuously monitors vital plant metrics—soil moisture, ambient temperature, humidity, and light exposure—and integrates seamlessly into your smart home.

---

## ✨ Features

- **Plant Health Monitoring:** Tracks soil moisture, ambient temperature, relative humidity, and light levels.
- **Home Assistant Integration:** Seamless MQTT Auto-Discovery support—entities appear automatically in your dashboard.
- **Battery & Low Power:** Optimized for deep sleep with configurable measurement intervals for long battery runtime.
- **Configurable Thresholds:** Custom min/max moisture and environmental alert limits per plant profile.
- **Local Web UI & REST API:** Embedded status page for quick inspections, manual calibration, and direct sensor readings.
- **Watering Alerts:** Notifications via Home Assistant, Webhooks, or MQTT before your plants dry out.

---

## 🛠️ Planned Hardware Setup

| Component | Function | Recommended Part |
| :--- | :--- | :--- |
| **Microcontroller** | Wi-Fi / processing | ESP32 or ESP8266 (NodeMCU / D1 Mini) |
| **Soil Moisture** | Capacitive soil humidity detection | Capacitive Soil Moisture Sensor v1.2 / v2.0 |
| **Climate Sensor** | Ambient temperature & humidity | BME280 (I2C) or DHT22 / SHT31 |
| **Light Sensor** | Sunlight / ambient light tracking | BH1750 (I2C) or analog photoresistor |
| **Power Supply** | Battery or USB | 18650 Li-Ion + TP4056 or 5V USB |

---

## 🚀 Getting Started

### Prerequisites

- [PlatformIO](https://platformio.org/) (CLI or VS Code extension)
- MQTT broker (e.g. Mosquitto) / Home Assistant instance (optional)

### Setup & Configuration

1. Clone the repository:
   ```bash
   git clone https://github.com/PoebelPogge/SproutScout.git
   cd SproutScout
   ```

2. Copy the example configuration:
   ```bash
   cp include/secrets.h.example include/secrets.h
   ```

3. Update your Wi-Fi credentials and MQTT broker details in `include/secrets.h`.

4. Build and flash the firmware:
   ```bash
   pio run -t upload
   ```

5. Monitor serial output:
   ```bash
   pio device monitor
   ```

---

## 📡 MQTT & Home Assistant Integration

When enabled, SproutScout automatically registers itself with Home Assistant via MQTT Discovery:

- **Sensors:**
  - `sensor.sproutscout_soil_moisture` (%)
  - `sensor.sproutscout_temperature` (°C)
  - `sensor.sproutscout_humidity` (%)
  - `sensor.sproutscout_illuminance` (lx)
  - `sensor.sproutscout_battery` (%)

- **Topics:**
  - `sproutscout/state` – JSON payload with latest sensor readings
  - `sproutscout/availability` – `online` / `offline` status (LWT)

---

## 🗺️ Roadmap

- [ ] Core firmware skeleton (PlatformIO)
- [ ] Capacitive moisture sensor calibration tool
- [ ] Deep sleep & power optimization routines
- [ ] Home Assistant MQTT Auto-Discovery entities
- [ ] Multi-sensor support (monitoring multiple plants with one ESP32)
- [ ] 3D-printable weatherproof enclosure model

---

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.
