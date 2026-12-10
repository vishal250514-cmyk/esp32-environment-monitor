(() => {
  const BUFFER_SIZE = 20;
  const STORAGE_KEY = "env_monitor_recorded_session_v1";

  // Exact firmware thresholds from environment_live_web.ino & enivronment_sketch2.ino
  function getSoundStatus(p2p) {
    if (p2p < 220) return "QUIET";
    if (p2p < 500) return "MODERATE";
    return "LOUD";
  }

  function getRecommendation(temp, hum, p2p) {
    if (Number.isNaN(temp) || Number.isNaN(hum) || temp === null || hum === null) {
      return "Check sensor";
    }
    if (temp >= 30.0) return "Ventilate room";
    if (hum >= 70.0) return "Check airflow";
    if (p2p >= 500) return "Reduce noise";
    return "Conditions OK";
  }

  function formatUptime(ms) {
    const totalSec = Math.floor(ms / 1000);
    const h = String(Math.floor(totalSec / 3600)).padStart(2, "0");
    const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
    const s = String(totalSec % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }

  const SCENARIOS = {
    live: {
      label: "Sample Telemetry (Live Stream)",
      baseTemp: 24.8,
      baseHum: 54.0,
      baseSound: 165,
      tempDrift: 0.4,
      humDrift: 1.5,
      soundSwing: 110,
      records: [
        { timeMs: 2000, temp: 24.1, hum: 52.4, p2p: 138 },
        { timeMs: 3000, temp: 24.1, hum: 52.5, p2p: 152 },
        { timeMs: 4000, temp: 24.2, hum: 52.8, p2p: 184 },
        { timeMs: 5000, temp: 24.2, hum: 52.8, p2p: 210 },
        { timeMs: 6000, temp: 24.3, hum: 53.0, p2p: 245 },
        { timeMs: 7000, temp: 24.3, hum: 53.1, p2p: 196 },
        { timeMs: 8000, temp: 24.4, hum: 53.4, p2p: 162 },
        { timeMs: 9000, temp: 24.4, hum: 53.4, p2p: 149 },
        { timeMs: 10000, temp: 24.5, hum: 53.6, p2p: 175 },
        { timeMs: 11000, temp: 24.5, hum: 53.6, p2p: 268 },
        { timeMs: 12000, temp: 24.6, hum: 53.9, p2p: 312 },
        { timeMs: 13000, temp: 24.6, hum: 54.0, p2p: 228 },
        { timeMs: 14000, temp: 24.7, hum: 54.2, p2p: 188 },
        { timeMs: 15000, temp: 24.7, hum: 54.2, p2p: 155 },
        { timeMs: 16000, temp: 24.8, hum: 54.4, p2p: 142 },
        { timeMs: 17000, temp: 24.8, hum: 54.5, p2p: 167 },
        { timeMs: 18000, temp: 24.9, hum: 54.6, p2p: 194 },
        { timeMs: 19000, temp: 24.9, hum: 54.6, p2p: 205 },
        { timeMs: 20000, temp: 25.0, hum: 54.8, p2p: 178 },
        { timeMs: 21000, temp: 25.0, hum: 54.8, p2p: 160 }
      ]
    },
    normal: {
      label: "Sample: Morning Lecture",
      baseTemp: 23.4,
      baseHum: 48.5,
      baseSound: 145,
      tempDrift: 0.2,
      humDrift: 0.8,
      soundSwing: 55,
      records: Array.from({ length: 20 }, (_, i) => ({
        timeMs: (i + 2) * 1000,
        temp: Number((23.1 + Math.sin(i / 4) * 0.3).toFixed(1)),
        hum: Number((48.0 + Math.cos(i / 5) * 0.9).toFixed(1)),
        p2p: Math.round(135 + Math.sin(i * 0.9) * 35 + (i % 5 === 0 ? 45 : 0))
      }))
    },
    warm: {
      label: "Sample: Warm Afternoon",
      baseTemp: 30.8,
      baseHum: 56.2,
      baseSound: 240,
      tempDrift: 0.4,
      humDrift: 1.0,
      soundSwing: 75,
      records: Array.from({ length: 20 }, (_, i) => ({
        timeMs: (i + 2) * 1000,
        temp: Number((29.4 + i * 0.11).toFixed(1)),
        hum: Number((55.2 + Math.sin(i / 3) * 1.2).toFixed(1)),
        p2p: Math.round(215 + Math.sin(i * 0.7) * 55)
      }))
    },
    humid: {
      label: "Sample: Rainy Day Humidity",
      baseTemp: 26.2,
      baseHum: 74.5,
      baseSound: 195,
      tempDrift: 0.3,
      humDrift: 1.4,
      soundSwing: 65,
      records: Array.from({ length: 20 }, (_, i) => ({
        timeMs: (i + 2) * 1000,
        temp: Number((26.0 + Math.sin(i / 4) * 0.4).toFixed(1)),
        hum: Number((68.5 + i * 0.42).toFixed(1)),
        p2p: Math.round(180 + Math.cos(i * 0.8) * 45)
      }))
    },
    loud: {
      label: "Sample: Group Activity",
      baseTemp: 26.9,
      baseHum: 58.0,
      baseSound: 565,
      tempDrift: 0.3,
      humDrift: 1.0,
      soundSwing: 160,
      records: Array.from({ length: 20 }, (_, i) => ({
        timeMs: (i + 2) * 1000,
        temp: Number((26.5 + Math.sin(i / 5) * 0.4).toFixed(1)),
        hum: Number((57.4 + Math.cos(i / 4) * 1.1).toFixed(1)),
        p2p: Math.round(420 + (i > 7 ? 155 : 30) + Math.sin(i * 1.3) * 75)
      }))
    }
  };

  function loadPersistedSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function savePersistedSession(rows) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  const state = {
    scenario: "live",
    streaming: true,
    overrideActive: false,
    serialConnected: false,
    serialPort: null,
    serialReader: null,
    readableStreamClosed: null,
    recording: false,
    recordedRows: loadPersistedSession(),
    rawLines: [],
    lastSyncWallTime: null,
    records: [],
    writeIndex: 0,
    tickTimeMs: 21000,
    stepIndex: 0
  };

  const el = {
    scenarioSelect: document.getElementById("scenarioSelect"),
    playPauseBtn: document.getElementById("playPauseBtn"),
    playPauseIcon: document.getElementById("playPauseIcon"),
    playPauseText: document.getElementById("playPauseText"),
    serialConnectBtn: document.getElementById("serialConnectBtn"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),

    noticeBanner: document.getElementById("noticeBanner"),
    noticeText: document.getElementById("noticeText"),
    dismissNoticeBtn: document.getElementById("dismissNoticeBtn"),

    recBadge: document.getElementById("recBadge"),
    oledSyncBadge: document.getElementById("oledSyncBadge"),
    recorderMeta: document.getElementById("recorderMeta"),
    recordedCountVal: document.getElementById("recordedCountVal"),
    lastSyncTimeVal: document.getElementById("lastSyncTimeVal"),
    recordToggleBtn: document.getElementById("recordToggleBtn"),
    downloadRecordedBtn: document.getElementById("downloadRecordedBtn"),
    clearRecordedBtn: document.getElementById("clearRecordedBtn"),

    recommendationBanner: document.getElementById("recommendationBanner"),
    statusBadge: document.getElementById("statusBadge"),
    recommendationTitle: document.getElementById("recommendationTitle"),
    recommendationDesc: document.getElementById("recommendationDesc"),
    dataSourceLabel: document.getElementById("dataSourceLabel"),
    gpioAlertState: document.getElementById("gpioAlertState"),
    uptimeDisplay: document.getElementById("uptimeDisplay"),

    tempValue: document.getElementById("tempValue"),
    tempMinMax: document.getElementById("tempMinMax"),
    tempThresholdChip: document.getElementById("tempThresholdChip"),

    humValue: document.getElementById("humValue"),
    humMinMax: document.getElementById("humMinMax"),
    humThresholdChip: document.getElementById("humThresholdChip"),

    soundP2PValue: document.getElementById("soundP2PValue"),
    soundStatusPill: document.getElementById("soundStatusPill"),
    avgSoundValue: document.getElementById("avgSoundValue"),

    bufferCountValue: document.getElementById("bufferCountValue"),
    bufferFillChip: document.getElementById("bufferFillChip"),
    bufferBarFill: document.getElementById("bufferBarFill"),
    writeIdxLabel: document.getElementById("writeIdxLabel"),

    climateChart: document.getElementById("climateChart"),
    climateTooltip: document.getElementById("climateTooltip"),
    soundChart: document.getElementById("soundChart"),
    soundTooltip: document.getElementById("soundTooltip"),

    oledModeSelect: document.getElementById("oledModeSelect"),
    oledTemp: document.getElementById("oledTemp"),
    oledHum: document.getElementById("oledHum"),
    oledSound: document.getElementById("oledSound"),
    oledLine5: document.getElementById("oledLine5"),

    sandboxPanel: document.getElementById("sandboxPanel"),
    tempSlider: document.getElementById("tempSlider"),
    tempSliderVal: document.getElementById("tempSliderVal"),
    humSlider: document.getElementById("humSlider"),
    humSliderVal: document.getElementById("humSliderVal"),
    soundSlider: document.getElementById("soundSlider"),
    soundSliderVal: document.getElementById("soundSliderVal"),
    resetOverrideBtn: document.getElementById("resetOverrideBtn"),

    csvTableBody: document.getElementById("csvTableBody"),
    exportCsvBtn: document.getElementById("exportCsvBtn"),
    csvImportInput: document.getElementById("csvImportInput"),
    rawSerialConsole: document.getElementById("rawSerialConsole")
  };

  function showNotice(msg) {
    el.noticeText.textContent = msg;
    el.noticeBanner.hidden = false;
  }

  function hideNotice() {
    el.noticeBanner.hidden = true;
  }

  function appendRawLine(line) {
    state.rawLines.push(line);
    if (state.rawLines.length > 15) state.rawLines.shift();
    el.rawSerialConsole.textContent = state.rawLines.join("\n");
  }

  function loadScenario(key) {
    const sc = SCENARIOS[key] || SCENARIOS.live;
    state.scenario = key;
    state.overrideActive = false;
    state.records = sc.records.map((r, idx) => ({
      timeMs: r.timeMs,
      temp: r.temp,
      hum: r.hum,
      p2p: r.p2p,
      soundStatus: getSoundStatus(r.p2p),
      bufferCount: Math.min(BUFFER_SIZE, idx + 1),
      recommendation: getRecommendation(r.temp, r.hum, r.p2p)
    }));
    state.writeIndex = state.records.length % BUFFER_SIZE;
    state.tickTimeMs = state.records[state.records.length - 1].timeMs;
    state.stepIndex = 20;

    const latest = state.records[state.records.length - 1];
    syncSliders(latest.temp, latest.hum, latest.p2p);
    renderAll();
  }

  function pushRecord(rec, isRealHardware = false) {
    const soundStatus = rec.soundStatus || getSoundStatus(rec.p2p);
    const recommendation = rec.recommendation || getRecommendation(rec.temp, rec.hum, rec.p2p);
    const nextCount = rec.bufferCount || Math.min(BUFFER_SIZE, state.records.length + 1);

    const normalized = {
      timeMs: rec.timeMs,
      temp: Number.isNaN(rec.temp) ? NaN : Number(rec.temp.toFixed(1)),
      hum: Number.isNaN(rec.hum) ? NaN : Number(rec.hum.toFixed(1)),
      p2p: Math.max(0, Math.min(4095, Math.round(rec.p2p))),
      soundStatus,
      bufferCount: nextCount,
      recommendation
    };

    if (state.records.length >= BUFFER_SIZE) {
      state.records.shift();
    }
    state.records.push(normalized);
    state.writeIndex = (state.writeIndex + 1) % BUFFER_SIZE;

    if (isRealHardware) {
      state.lastSyncWallTime = new Date();
    }

    if (state.recording) {
      state.recordedRows.push({
        timestampIso: new Date().toISOString(),
        timeMs: normalized.timeMs,
        temp: Number.isNaN(normalized.temp) ? "NA" : normalized.temp.toFixed(1),
        hum: Number.isNaN(normalized.hum) ? "NA" : normalized.hum.toFixed(1),
        p2p: normalized.p2p,
        soundStatus: normalized.soundStatus,
        bufferCount: normalized.bufferCount,
        recommendation: normalized.recommendation
      });
      savePersistedSession(state.recordedRows);
    }
  }

  function syncSliders(temp, hum, p2p) {
    if (!Number.isNaN(temp) && temp !== null) {
      el.tempSlider.value = temp;
      el.tempSliderVal.textContent = `${temp.toFixed(1)} °C`;
    }
    if (!Number.isNaN(hum) && hum !== null) {
      el.humSlider.value = hum;
      el.humSliderVal.textContent = `${hum.toFixed(1)} %`;
    }
    el.soundSlider.value = p2p;
    el.soundSliderVal.textContent = `${p2p}`;
  }

  function getAverageRecentSound() {
    if (state.records.length === 0) return 0;
    const sum = state.records.reduce((acc, r) => acc + r.p2p, 0);
    return sum / state.records.length;
  }

  function renderRecorderBar() {
    el.recordedCountVal.textContent = String(state.recordedRows.length);
    el.downloadRecordedBtn.disabled = state.recordedRows.length === 0;
    el.clearRecordedBtn.disabled = state.recordedRows.length === 0;

    if (state.lastSyncWallTime) {
      el.lastSyncTimeVal.textContent = state.lastSyncWallTime.toLocaleTimeString();
    } else {
      el.lastSyncTimeVal.textContent = "--";
    }

    if (state.recording) {
      el.recBadge.textContent = "● REC";
      el.recBadge.className = "rec-badge rec-active";
      el.recordToggleBtn.textContent = "⏹ Stop Rec";
    } else {
      el.recBadge.textContent = "STANDBY";
      el.recBadge.className = "rec-badge rec-idle";
      el.recordToggleBtn.textContent = "● Record";
    }

    if (state.serialConnected) {
      el.oledSyncBadge.textContent = "LIVE ESP32 OLED SYNC";
      el.recorderMeta.textContent = state.recording
        ? "Recording real-time ESP32 readings synchronized with the SSD1306 OLED display."
        : "Connected to ESP32. Click Record to save incoming real sensor frames to CSV.";
    } else {
      el.oledSyncBadge.textContent = "Sample Mode";
      el.recorderMeta.textContent =
        "Connect your ESP32 via USB Serial to stream exact OLED readings and record real sensor data (persisted locally).";
    }

    el.scenarioSelect.disabled = state.serialConnected;
    el.playPauseBtn.disabled = state.serialConnected;
    el.sandboxPanel.classList.toggle("sandbox-disabled", state.serialConnected);
  }

  function renderAll() {
    renderRecorderBar();

    if (state.records.length === 0) {
      el.dataSourceLabel.textContent = state.serialConnected
        ? "Live ESP32 (Waiting...)"
        : "No Data";
      el.gpioAlertState.textContent = "LOW";
      el.uptimeDisplay.textContent = "00:00:00";
      el.tempValue.textContent = "--";
      el.tempMinMax.textContent = "Min -- / Max -- °C";
      el.humValue.textContent = "--";
      el.humMinMax.textContent = "Min -- / Max -- %";
      el.soundP2PValue.textContent = "--";
      el.avgSoundValue.textContent = "--";
      el.bufferCountValue.textContent = "0";
      el.bufferFillChip.textContent = `0 / ${BUFFER_SIZE} slots`;
      el.bufferBarFill.style.width = "0%";
      el.oledTemp.textContent = "Temperature: --";
      el.oledHum.textContent = "Humidity: --";
      el.oledSound.textContent = "Sound: --";
      el.oledLine5.textContent = "Advice: Waiting for data";
      el.climateChart.innerHTML = "";
      el.soundChart.innerHTML = "";
      el.csvTableBody.innerHTML = "";
      return;
    }

    const latest = state.records[state.records.length - 1];
    const soundStatus = latest.soundStatus || getSoundStatus(latest.p2p);
    const recommendation = latest.recommendation || getRecommendation(latest.temp, latest.hum, latest.p2p);
    const avgSound = getAverageRecentSound();

    // Banner
    el.recommendationBanner.classList.remove("status-ok", "status-warn", "status-alert");
    if (recommendation === "Conditions OK") {
      el.recommendationBanner.classList.add("status-ok");
      el.statusBadge.textContent = "CONDITIONS OK";
      el.recommendationDesc.textContent =
        "Temperature < 30.0 °C, Humidity < 70.0 %, and Sound Peak-to-Peak < 500.";
    } else if (recommendation === "Ventilate room") {
      el.recommendationBanner.classList.add("status-alert");
      el.statusBadge.textContent = "HEAT ALERT";
      el.recommendationDesc.textContent =
        "Priority 1 triggered: Temperature >= 30.0 °C. Open windows or increase ventilation.";
    } else if (recommendation === "Check airflow") {
      el.recommendationBanner.classList.add("status-warn");
      el.statusBadge.textContent = "HUMIDITY ALERT";
      el.recommendationDesc.textContent =
        "Priority 2 triggered: Humidity >= 70.0 %. Inspect classroom airflow.";
    } else if (recommendation === "Reduce noise") {
      el.recommendationBanner.classList.add("status-alert");
      el.statusBadge.textContent = "NOISE ALERT";
      el.recommendationDesc.textContent =
        "Priority 3 triggered: Sound Peak-to-Peak >= 500 (LOUD). GPIO 6 alert output HIGH.";
    } else {
      el.recommendationBanner.classList.add("status-warn");
      el.statusBadge.textContent = "SENSOR CHECK";
      el.recommendationDesc.textContent = "DHT22 returned NaN reading; check GPIO 4 wiring.";
    }
    el.recommendationTitle.textContent = recommendation;

    if (state.serialConnected) {
      el.dataSourceLabel.textContent = "Live ESP32 OLED Sync";
    } else if (state.overrideActive) {
      el.dataSourceLabel.textContent = "Manual Slider Override";
    } else {
      el.dataSourceLabel.textContent = SCENARIOS[state.scenario].label;
    }

    el.gpioAlertState.textContent = latest.p2p >= 500 ? "HIGH (Alert)" : "LOW";
    el.uptimeDisplay.textContent = formatUptime(latest.timeMs);

    const validTemps = state.records.map((r) => r.temp).filter((v) => !Number.isNaN(v));
    const validHums = state.records.map((r) => r.hum).filter((v) => !Number.isNaN(v));

    el.tempValue.textContent = Number.isNaN(latest.temp) ? "--" : latest.temp.toFixed(1);
    el.tempMinMax.textContent = validTemps.length
      ? `Min ${Math.min(...validTemps).toFixed(1)} / Max ${Math.max(...validTemps).toFixed(1)} °C`
      : "Min -- / Max -- °C";
    el.tempThresholdChip.classList.toggle("tripped", !Number.isNaN(latest.temp) && latest.temp >= 30.0);

    el.humValue.textContent = Number.isNaN(latest.hum) ? "--" : latest.hum.toFixed(1);
    el.humMinMax.textContent = validHums.length
      ? `Min ${Math.min(...validHums).toFixed(1)} / Max ${Math.max(...validHums).toFixed(1)} %`
      : "Min -- / Max -- %";
    el.humThresholdChip.classList.toggle("tripped", !Number.isNaN(latest.hum) && latest.hum >= 70.0);

    el.soundP2PValue.textContent = latest.p2p;
    el.avgSoundValue.textContent = avgSound.toFixed(1);
    el.soundStatusPill.textContent = soundStatus;
    el.soundStatusPill.className = `sound-pill sound-${soundStatus.toLowerCase()}`;

    const bufDisplay = latest.bufferCount || state.records.length;
    el.bufferCountValue.textContent = bufDisplay;
    el.bufferFillChip.textContent = `${bufDisplay} / ${BUFFER_SIZE} slots`;
    el.bufferBarFill.style.width = `${(bufDisplay / BUFFER_SIZE) * 100}%`;
    el.writeIdxLabel.textContent = `Idx: ${state.writeIndex}`;

    // Virtual OLED Mirror (matches updateOLED() line-by-line)
    el.oledTemp.textContent = Number.isNaN(latest.temp)
      ? "Temperature: --"
      : `Temperature: ${latest.temp.toFixed(1)} C`;
    el.oledHum.textContent = Number.isNaN(latest.hum)
      ? "Humidity: --"
      : `Humidity: ${latest.hum.toFixed(1)} %`;
    el.oledSound.textContent = `Sound: ${soundStatus}`;
    el.oledLine5.textContent =
      el.oledModeSelect.value === "sketch1"
        ? `Peak-to-Peak: ${latest.p2p}`
        : `Advice: ${recommendation}`;

    renderClimateChart();
    renderSoundChart();
    renderTable();
  }

  function renderClimateChart() {
    const svg = el.climateChart;
    const W = 720;
    const H = 200;
    const pad = { top: 14, right: 20, bottom: 26, left: 42 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const minY = 15;
    const maxY = 90;
    const yScale = (val) => pad.top + plotH - ((val - minY) / (maxY - minY)) * plotH;
    const xScale = (i, len) =>
      len <= 1 ? pad.left + plotW / 2 : pad.left + (i / (len - 1)) * plotW;

    const gridYs = [20, 30, 50, 70, 90];
    let markup = "";

    gridYs.forEach((yVal) => {
      const y = yScale(yVal);
      const isAlert = yVal === 30 || yVal === 70;
      markup += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="${
        isAlert ? "#ef4444" : "currentColor"
      }" stroke-opacity="${isAlert ? 0.45 : 0.12}" stroke-dasharray="${
        isAlert ? "5 4" : "none"
      }" />`;
      markup += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="currentColor" opacity="0.65">${yVal}</text>`;
    });

    const ptsTemp = [];
    const ptsHum = [];
    state.records.forEach((r, i) => {
      const x = xScale(i, state.records.length);
      if (!Number.isNaN(r.temp)) ptsTemp.push({ x, y: yScale(r.temp), r, i });
      if (!Number.isNaN(r.hum)) ptsHum.push({ x, y: yScale(r.hum), r, i });
    });

    if (ptsHum.length > 1) {
      const d = ptsHum.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
      markup += `<path d="${d}" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-linejoin="round" />`;
    }
    if (ptsTemp.length > 1) {
      const d = ptsTemp.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
      markup += `<path d="${d}" fill="none" stroke="#ea580c" stroke-width="2.5" stroke-linejoin="round" />`;
    }

    state.records.forEach((r, i) => {
      const x = xScale(i, state.records.length);
      if (i === 0 || i === state.records.length - 1 || i % 4 === 0) {
        markup += `<text x="${x}" y="${H - 6}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.6">${Math.round(
          r.timeMs / 1000
        )}s</text>`;
      }
    });

    ptsHum.forEach((p) => {
      markup += `<circle cx="${p.x}" cy="${p.y}" r="4" fill="#0284c7" stroke="#ffffff" stroke-width="1.5" class="chart-pt" data-kind="climate" data-idx="${p.i}" />`;
    });
    ptsTemp.forEach((p) => {
      markup += `<circle cx="${p.x}" cy="${p.y}" r="4" fill="#ea580c" stroke="#ffffff" stroke-width="1.5" class="chart-pt" data-kind="climate" data-idx="${p.i}" />`;
    });

    svg.innerHTML = markup;
    attachChartTooltips(svg, el.climateTooltip, "climate");
  }

  function renderSoundChart() {
    const svg = el.soundChart;
    const W = 720;
    const H = 175;
    const pad = { top: 14, right: 20, bottom: 26, left: 42 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const maxPeak = Math.max(700, ...state.records.map((r) => r.p2p + 60));
    const yScale = (val) => pad.top + plotH - (val / maxPeak) * plotH;

    let markup = "";
    [0, 220, 500].forEach((val) => {
      const y = yScale(val);
      const color = val === 500 ? "#ef4444" : val === 220 ? "#d97706" : "currentColor";
      markup += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="${color}" stroke-opacity="${
        val === 0 ? 0.18 : 0.55
      }" stroke-dasharray="${val === 0 ? "none" : "5 4"}" />`;
      markup += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="currentColor" opacity="0.65">${val}</text>`;
    });

    const barGap = 5;
    const count = state.records.length;
    const barW = Math.max(8, plotW / Math.max(1, count) - barGap);

    state.records.forEach((r, i) => {
      const x = pad.left + i * (plotW / count) + barGap / 2;
      const y = yScale(r.p2p);
      const h = Math.max(2, pad.top + plotH - y);
      const status = r.soundStatus || getSoundStatus(r.p2p);
      const fill =
        status === "LOUD" ? "#ef4444" : status === "MODERATE" ? "#f59e0b" : "#7c3aed";
      markup += `<rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="4" fill="${fill}" opacity="0.88" class="chart-pt" data-kind="sound" data-idx="${i}" />`;

      if (i === 0 || i === count - 1 || i % 4 === 0) {
        markup += `<text x="${x + barW / 2}" y="${H - 6}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.6">${Math.round(
          r.timeMs / 1000
        )}s</text>`;
      }
    });

    svg.innerHTML = markup;
    attachChartTooltips(svg, el.soundTooltip, "sound");
  }

  function attachChartTooltips(svg, tooltip, kind) {
    svg.querySelectorAll(".chart-pt").forEach((node) => {
      node.addEventListener("mouseenter", () => {
        const idx = Number(node.getAttribute("data-idx"));
        const r = state.records[idx];
        if (!r) return;
        const status = r.soundStatus || getSoundStatus(r.p2p);
        tooltip.innerHTML =
          kind === "climate"
            ? `<strong>t=${(r.timeMs / 1000).toFixed(1)}s</strong> • Temp: ${
                Number.isNaN(r.temp) ? "NA" : r.temp
              } °C • Hum: ${Number.isNaN(r.hum) ? "NA" : r.hum} %`
            : `<strong>t=${(r.timeMs / 1000).toFixed(1)}s</strong> • P2P: ${r.p2p} (${status})`;
        tooltip.hidden = false;

        const rect = svg.getBoundingClientRect();
        const targetRect = node.getBoundingClientRect();
        const left = Math.min(rect.width - 180, Math.max(6, targetRect.left - rect.left - 30));
        const top = Math.max(4, targetRect.top - rect.top - 34);
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
      });

      node.addEventListener("mouseleave", () => {
        tooltip.hidden = true;
      });
    });
  }

  function renderTable() {
    const rows = [...state.records].reverse();
    el.csvTableBody.innerHTML = rows
      .map((r, idx) => {
        const soundStatus = r.soundStatus || getSoundStatus(r.p2p);
        const rec = r.recommendation || getRecommendation(r.temp, r.hum, r.p2p);
        const soundClass = `sound-${soundStatus.toLowerCase()}`;
        const recClass =
          rec === "Conditions OK"
            ? "sound-quiet"
            : rec === "Check airflow" || rec === "Check sensor"
            ? "sound-moderate"
            : "sound-loud";
        return `
          <tr>
            <td class="mono">${rows.length - idx}</td>
            <td class="mono">${r.timeMs}</td>
            <td class="mono">${Number.isNaN(r.temp) ? "NA" : r.temp.toFixed(1)}</td>
            <td class="mono">${Number.isNaN(r.hum) ? "NA" : r.hum.toFixed(1)}</td>
            <td class="mono">${r.p2p}</td>
            <td><span class="pill-inline ${soundClass}">${soundStatus}</span></td>
            <td class="mono">${r.bufferCount}</td>
            <td><span class="pill-inline ${recClass}">${rec}</span></td>
          </tr>
        `;
      })
      .join("");
  }

  // Simulated 1-second sensor tick (only when ESP32 is NOT connected)
  setInterval(() => {
    if (!state.streaming || state.serialConnected) return;

    state.tickTimeMs += 1000;
    state.stepIndex += 1;

    if (state.overrideActive) {
      const t = parseFloat(el.tempSlider.value);
      const h = parseFloat(el.humSlider.value);
      const s = parseInt(el.soundSlider.value, 10);
      pushRecord({ timeMs: state.tickTimeMs, temp: t, hum: h, p2p: s }, false);
    } else {
      const sc = SCENARIOS[state.scenario] || SCENARIOS.live;
      const i = state.stepIndex;
      const temp = sc.baseTemp + Math.sin(i * 0.25) * sc.tempDrift + (Math.random() - 0.5) * 0.2;
      const hum = sc.baseHum + Math.cos(i * 0.2) * sc.humDrift + (Math.random() - 0.5) * 0.4;
      const spike = i % 11 === 0 ? sc.soundSwing * 1.15 : 0;
      const p2p = sc.baseSound + Math.sin(i * 0.7) * (sc.soundSwing * 0.45) + spike + (Math.random() - 0.5) * 35;
      pushRecord({ timeMs: state.tickTimeMs, temp, hum, p2p }, false);
      syncSliders(
        Number(temp.toFixed(1)),
        Number(hum.toFixed(1)),
        Math.max(20, Math.round(p2p))
      );
    }
    renderAll();
  }, 1000);

  // Event listeners
  el.dismissNoticeBtn.addEventListener("click", hideNotice);

  el.scenarioSelect.addEventListener("change", (e) => {
    loadScenario(e.target.value);
  });

  el.playPauseBtn.addEventListener("click", () => {
    state.streaming = !state.streaming;
    el.playPauseIcon.textContent = state.streaming ? "⏸" : "▶";
    el.playPauseText.textContent = state.streaming ? "Pause Stream" : "Resume Stream";
  });

  el.oledModeSelect.addEventListener("change", renderAll);

  [el.tempSlider, el.humSlider, el.soundSlider].forEach((slider) => {
    slider.addEventListener("input", () => {
      if (state.serialConnected) return;
      state.overrideActive = true;
      const t = parseFloat(el.tempSlider.value);
      const h = parseFloat(el.humSlider.value);
      const s = parseInt(el.soundSlider.value, 10);
      el.tempSliderVal.textContent = `${t.toFixed(1)} °C`;
      el.humSliderVal.textContent = `${h.toFixed(1)} %`;
      el.soundSliderVal.textContent = `${s}`;
      state.tickTimeMs += 1000;
      pushRecord({ timeMs: state.tickTimeMs, temp: t, hum: h, p2p: s }, false);
      renderAll();
    });
  });

  el.resetOverrideBtn.addEventListener("click", () => {
    state.overrideActive = false;
    renderAll();
  });

  el.themeToggleBtn.addEventListener("click", () => {
    const isDark = document.body.classList.toggle("dark");
    el.themeToggleBtn.textContent = isDark ? "☀️" : "🌙";
  });

  // Real Data Session Recording Controls
  el.recordToggleBtn.addEventListener("click", () => {
    state.recording = !state.recording;
    renderRecorderBar();
  });

  el.downloadRecordedBtn.addEventListener("click", () => {
    if (state.recordedRows.length === 0) return;
    const header =
      "timestamp_iso,time_ms,temp_c,humidity_pct,sound_p2p,sound_status,buffer_count,recommendation";
    const lines = state.recordedRows.map(
      (r) =>
        `${r.timestampIso},${r.timeMs},${r.temp},${r.hum},${r.p2p},${r.soundStatus},${r.bufferCount},${r.recommendation}`
    );
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    downloadCSV(`esp32_recorded_${stamp}.csv`, [header, ...lines].join("\n"));
  });

  el.clearRecordedBtn.addEventListener("click", () => {
    state.recordedRows = [];
    savePersistedSession([]);
    renderRecorderBar();
  });

  function downloadCSV(filename, content) {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Export 20-record Buffer CSV
  el.exportCsvBtn.addEventListener("click", () => {
    const header = "time_ms,temp_c,humidity_pct,sound_p2p,sound_status,buffer_count,recommendation";
    const lines = state.records.map((r) => {
      const t = Number.isNaN(r.temp) ? "NA" : r.temp.toFixed(1);
      const h = Number.isNaN(r.hum) ? "NA" : r.hum.toFixed(1);
      const status = r.soundStatus || getSoundStatus(r.p2p);
      const rec = r.recommendation || getRecommendation(r.temp, r.hum, r.p2p);
      return `${r.timeMs},${t},${h},${r.p2p},${status},${r.bufferCount},${rec}`;
    });
    downloadCSV(`environment_buffer_${state.serialConnected ? "live" : state.scenario}.csv`, [header, ...lines].join("\n"));
  });

  // Import CSV from Serial Monitor logs
  el.csvImportInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed = [];
    for (const line of lines) {
      if (line.startsWith("time_ms") || line.startsWith("timestamp_iso") || line.startsWith("ENVIRONMENT")) {
        continue;
      }
      const parts = line.split(",");
      // Support both 7-col firmware CSV and 8-col recorded CSV (with timestamp_iso prefix)
      const offset = parts.length >= 8 && parts[0].includes("T") ? 1 : 0;
      if (parts.length < 4 + offset) continue;
      const timeMs = Number(parts[offset]);
      const temp = parts[offset + 1] === "NA" ? NaN : parseFloat(parts[offset + 1]);
      const hum = parts[offset + 2] === "NA" ? NaN : parseFloat(parts[offset + 2]);
      const p2p = parseInt(parts[offset + 3], 10);
      if (!Number.isNaN(timeMs) && !Number.isNaN(p2p)) {
        parsed.push({
          timeMs,
          temp,
          hum,
          p2p,
          soundStatus: parts[offset + 4] || getSoundStatus(p2p),
          bufferCount: Number(parts[offset + 5]) || undefined,
          recommendation: parts[offset + 6] || getRecommendation(temp, hum, p2p)
        });
      }
    }
    if (parsed.length > 0) {
      state.streaming = false;
      el.playPauseIcon.textContent = "▶";
      el.playPauseText.textContent = "Resume Stream";
      state.records = parsed.slice(-BUFFER_SIZE).map((r, i) => ({
        ...r,
        bufferCount: r.bufferCount || Math.min(BUFFER_SIZE, i + 1)
      }));
      state.overrideActive = false;
      renderAll();
    }
    e.target.value = "";
  });

  async function disconnectSerial() {
    state.serialConnected = false;
    state.recording = false;
    try {
      if (state.serialReader) {
        await state.serialReader.cancel();
      }
      if (state.readableStreamClosed) {
        await state.readableStreamClosed.catch(() => {});
      }
      if (state.serialPort) {
        await state.serialPort.close();
      }
    } catch (err) {
      console.warn("Error closing serial port:", err);
    } finally {
      state.serialReader = null;
      state.readableStreamClosed = null;
      state.serialPort = null;
      el.serialConnectBtn.textContent = "🔌 Connect ESP32 (Serial)";
      renderRecorderBar();
    }
  }

  function parseIncomingSerialLine(rawLine) {
    const line = rawLine.trim();
    if (!line) return;
    appendRawLine(line);

    const parts = line.split(",");
    if (parts.length >= 7 && !Number.isNaN(Number(parts[0]))) {
      const timeMs = Number(parts[0]);
      const temp = parts[1] === "NA" ? NaN : parseFloat(parts[1]);
      const hum = parts[2] === "NA" ? NaN : parseFloat(parts[2]);
      const p2p = parseInt(parts[3], 10);
      const soundStatus = parts[4]?.trim() || getSoundStatus(p2p);
      const bufferCount = parseInt(parts[5], 10) || undefined;
      const recommendation = parts[6]?.trim() || getRecommendation(temp, hum, p2p);

      if (!Number.isNaN(p2p)) {
        pushRecord(
          { timeMs, temp, hum, p2p, soundStatus, bufferCount, recommendation },
          true
        );
        syncSliders(temp, hum, p2p);
        renderAll();
      }
    }
  }

  // Web Serial connection at 115200 baud
  el.serialConnectBtn.addEventListener("click", async () => {
    if (!("serial" in navigator)) {
      showNotice(
        "Web Serial requires Chrome or Edge opened via http://localhost (not file://). Double-click start_dashboard.bat in the website folder."
      );
      return;
    }

    if (state.serialConnected) {
      await disconnectSerial();
      return;
    }

    hideNotice();
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
      try {
        // Assert DTR/RTS so ESP32-S3 native USB CDC streams without waiting for Serial Monitor
        await port.setSignals({ dataTerminalReady: true, requestToSend: true });
      } catch {
        // Ignore on drivers that do not implement modem control lines
      }

      state.serialPort = port;
      state.serialConnected = true;
      state.recording = true;
      state.records = [];
      state.writeIndex = 0;
      state.rawLines = ["Connected at 115200 baud. Listening for ESP32 OLED frames..."];
      el.rawSerialConsole.textContent = state.rawLines.join("\n");
      el.serialConnectBtn.textContent = "🟢 Disconnect ESP32";
      renderAll();

      const decoder = new TextDecoderStream();
      state.readableStreamClosed = port.readable.pipeTo(decoder.writable);
      const reader = decoder.readable.getReader();
      state.serialReader = reader;

      let buffer = "";
      while (state.serialConnected) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || "";
        for (const line of lines) {
          parseIncomingSerialLine(line);
        }
      }
    } catch (err) {
      if (err && err.name !== "NotFoundError") {
        showNotice(
          `Serial error: ${err.message}. Make sure Arduino IDE Serial Monitor is closed and the ESP32 is plugged in.`
        );
      }
      await disconnectSerial();
    }
  });

  // Initialize with Live Sample Classroom Stream
  loadScenario("live");
})();
