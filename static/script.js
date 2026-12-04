let tempChartInstance = null;
let currentUnit = localStorage.getItem("weather-unit") === "f" ? "f" : "c";

document.addEventListener("DOMContentLoaded", () => {
  localStorage.removeItem("weather-recent-cities");
  initTheme();
  initClock();
  initSearchControls();
  initLocation();
  initAutoDetect();
  initWeatherMap();
  initSunArc();
  initChart();
  initUnitToggle();
  initWeatherScene();
});

function toDisplayTemp(celsius, unit) {
  return unit === "f" ? Math.round((celsius * 9) / 5 + 32) : Math.round(celsius);
}

function initTheme() {
  const button = document.getElementById("themeToggle");
  const saved = localStorage.getItem("weather-theme");
  const isDark = saved ? saved === "dark" : true;

  setTheme(isDark);
  button?.addEventListener("click", () => {
    setTheme(!document.body.classList.contains("dark-mode"));
  });

  function setTheme(dark) {
    document.body.classList.toggle("dark-mode", dark);
    if (button) {
      button.innerHTML = `<i class="fa-solid fa-${dark ? "sun" : "moon"}"></i>`;
      button.setAttribute("aria-label", `Switch to ${dark ? "light" : "dark"} theme`);
    }
    localStorage.setItem("weather-theme", dark ? "dark" : "light");
    if (tempChartInstance) {
      updateChartColors();
    }
  }
}

function initUnitToggle() {
  const buttons = document.querySelectorAll(".unit-btn");
  if (!buttons.length) return;

  const applyUnit = (unit) => {
    currentUnit = unit;
    localStorage.setItem("weather-unit", unit);

    buttons.forEach((btn) => {
      const active = btn.dataset.unit === unit;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    document.querySelectorAll(".temp-value[data-temp-c]").forEach((el) => {
      const c = Number(el.dataset.tempC);
      if (Number.isFinite(c)) {
        el.textContent = toDisplayTemp(c, unit);
      }
    });

    document.querySelectorAll(".temp-unit").forEach((el) => {
      el.textContent = unit.toUpperCase();
    });

    const cityName = document.getElementById("location-name")?.textContent?.split(",")[0]?.trim();
    const heroTemp = document.querySelector(".hero-temp .temp-value")?.textContent;
    if (cityName && heroTemp) {
      document.title = `${cityName} · ${heroTemp}°${unit.toUpperCase()} | Weather`;
    }

    if (tempChartInstance && typeof hourlyTemps !== "undefined") {
      tempChartInstance.data.datasets[0].data = hourlyTemps.map((t) => toDisplayTemp(t, unit));
      tempChartInstance.update();
    }
  };

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => applyUnit(btn.dataset.unit));
  });

  applyUnit(currentUnit);
}

function initClock() {
  const el = document.getElementById("liveClock");
  if (!el) return;
  const offset = Number(el.dataset.timezone);
  const hasOffset = el.dataset.timezone !== "" && Number.isFinite(offset);

  const render = () => {
    const cityTime = hasOffset ? new Date(Date.now() + offset * 1000) : new Date();
    const zone = hasOffset ? "UTC" : undefined;
    el.textContent = new Intl.DateTimeFormat([], {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: zone,
    }).format(cityTime);
  };

  render();
  setInterval(render, 30000);
}

function initSearchControls() {
  const form = document.querySelector(".search-form");
  const input = document.getElementById("city");
  const clearBtn = document.getElementById("clearSearch");
  if (!form || !input) return;

  const syncClear = () => {
    if (clearBtn) clearBtn.hidden = input.value.trim().length === 0;
  };

  syncClear();
  input.addEventListener("input", syncClear);

  clearBtn?.addEventListener("click", () => {
    input.value = "";
    syncClear();
    input.focus();
  });

  form.addEventListener("submit", () => {
    const btn = form.querySelector(".search-submit");
    if (btn) {
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    }
  });
}

function initAutoDetect() {
  const hasWeather = document.body.dataset.hasWeather === "true";
  const hasError = document.body.dataset.hasError === "true";
  if (hasWeather || hasError) return;

  const titleEl = document.getElementById("autoDetectTitle");
  const msgEl = document.getElementById("autoDetectMsg");

  if (!navigator.geolocation) {
    if (titleEl) titleEl.textContent = "Select a location";
    if (msgEl) msgEl.textContent = "Search any location above or click anywhere on the map to get weather.";
    return;
  }

  if (sessionStorage.getItem("weather-autodetect-tried")) {
    if (titleEl) titleEl.textContent = "Select a location";
    return;
  }

  sessionStorage.setItem("weather-autodetect-tried", "1");
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      window.location.replace(
        `/location?lat=${encodeURIComponent(coords.latitude)}&lon=${encodeURIComponent(coords.longitude)}`
      );
    },
    () => {
      if (titleEl) titleEl.textContent = "Select a location";
      if (msgEl) {
        msgEl.textContent = "Location access wasn't granted. Search above, tap Detect My Location, or click anywhere on the map.";
      }
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
  );
}

function initLocation() {
  const triggers = [document.getElementById("locationBtn"), document.getElementById("emptyLocateBtn")].filter(Boolean);
  triggers.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!navigator.geolocation) {
        return showLocationError("Location is not supported by this browser.");
      }
      const prevHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          window.location.assign(
            `/location?lat=${encodeURIComponent(coords.latitude)}&lon=${encodeURIComponent(coords.longitude)}`
          );
        },
        () => {
          btn.disabled = false;
          btn.innerHTML = prevHtml;
          showLocationError("Could not access your location. Please search or click on the map instead.");
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
      );
    });
  });

  document.getElementById("emptySearchBtn")?.addEventListener("click", () => {
    document.getElementById("city")?.focus();
  });
}

function showLocationError(message) {
  document.querySelector(".location-alert")?.remove();
  const alert = document.createElement("div");
  alert.className = "alert location-alert";
  alert.setAttribute("role", "alert");
  alert.innerHTML = `<i class="fa-solid fa-circle-exclamation"></i><span>${message}</span>`;
  document.querySelector(".topbar")?.insertAdjacentElement("afterend", alert);
  setTimeout(() => alert.remove(), 5000);
}

function initWeatherMap() {
  const el = document.getElementById("weatherMap");
  if (!el || typeof L === "undefined") return;

  const lat = Number(el.dataset.lat);
  const lon = Number(el.dataset.lon);
  const zoom = Number(el.dataset.zoom) || 9;
  const isPickerOnly = el.dataset.picker === "true";
  const city = el.dataset.city || "Selected Location";
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

  const map = L.map(el, {
    center: [lat, lon],
    zoom,
    zoomControl: false,
    attributionControl: false,
  });

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
  }).addTo(map);

  const radarPane = map.createPane("radarPane");
  radarPane.classList.add("leaflet-radar-pane");
  radarPane.style.zIndex = "250";
  radarPane.style.pointerEvents = "none";

  const pinIcon = L.divIcon({
    className: "",
    html: '<div class="map-pin"></div>',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });

  let activeMarker = null;
  if (!isPickerOnly) {
    activeMarker = L.marker([lat, lon], { icon: pinIcon }).addTo(map).bindPopup(`<strong>${city}</strong>`);
  }

  // Click anywhere on the map to select location and load weather
  map.on("click", (event) => {
    const pickedLat = event.latlng.lat.toFixed(4);
    const pickedLon = event.latlng.lng.toFixed(4);

    if (activeMarker) {
      activeMarker.setLatLng(event.latlng);
    } else {
      activeMarker = L.marker(event.latlng, { icon: pinIcon }).addTo(map);
    }

    const statusTitle = document.getElementById("mapStatusTitle");
    if (statusTitle) {
      statusTitle.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> <span>Loading location weather...</span>';
    }

    window.location.assign(`/location?lat=${encodeURIComponent(pickedLat)}&lon=${encodeURIComponent(pickedLon)}`);
  });

  let radarLayer = null;
  let activeLayerName = null;
  const layerBtns = document.querySelectorAll(".map-layer-btn");

  layerBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const layer = btn.dataset.layer;
      if (radarLayer) {
        map.removeLayer(radarLayer);
        radarLayer = null;
      }
      layerBtns.forEach((b) => b.classList.remove("is-active"));

      if (activeLayerName === layer) {
        activeLayerName = null;
      } else {
        activeLayerName = layer;
        radarLayer = L.tileLayer(`/tile/${layer}/{z}/{x}/{y}.png`, {
          opacity: 0.9,
          pane: "radarPane",
        }).addTo(map);
        btn.classList.add("is-active");
      }
    });
  });

  document.getElementById("mapCenterBtn")?.addEventListener("click", () => {
    map.setView([lat, lon], zoom, { animate: true });
  });
}

function initSunArc() {
  const wrap = document.getElementById("sunSchedule");
  const arc = document.getElementById("sunProgressArc");
  const marker = document.getElementById("sunMarker");
  const statusEl = document.getElementById("sunStatusText");
  const badge = document.getElementById("daylightBadge");
  if (!wrap || !arc || !marker || !statusEl) return;

  const sunrise = Number(wrap.dataset.sunrise);
  const sunset = Number(wrap.dataset.sunset);
  const now = Number(wrap.dataset.now) || Math.floor(Date.now() / 1000);
  if (!Number.isFinite(sunrise) || !Number.isFinite(sunset) || sunset <= sunrise) return;

  const totalSec = sunset - sunrise;
  const daylightHours = Math.floor(totalSec / 3600);
  const daylightMins = Math.round((totalSec % 3600) / 60);
  const daylightLabel = `${daylightHours}h ${daylightMins}m`;

  const rawProgress = (now - sunrise) / totalSec;
  const clamped = Math.max(0, Math.min(1, rawProgress));
  const isDay = rawProgress >= 0 && rawProgress <= 1;

  const totalLength = arc.getTotalLength();
  arc.style.strokeDasharray = `${totalLength}`;
  arc.style.strokeDashoffset = `${totalLength * (1 - clamped)}`;

  const angle = Math.PI * clamped;
  const cx = 120 - 90 * Math.cos(angle);
  const cy = 102 - 90 * Math.sin(angle);
  marker.setAttribute("cx", cx.toFixed(1));
  marker.setAttribute("cy", cy.toFixed(1));
  marker.classList.toggle("is-night", !isDay);

  if (badge) {
    badge.textContent = isDay ? "Daytime" : "Nighttime";
  }

  if (isDay) {
    const remainingSec = Math.max(0, sunset - now);
    const remH = Math.floor(remainingSec / 3600);
    const remM = Math.round((remainingSec % 3600) / 60);
    statusEl.textContent = `${daylightLabel} daylight · ${remH}h ${remM}m left`;
  } else {
    statusEl.textContent = `Below horizon · ${daylightLabel} daylight`;
  }
}

function getChartTheme() {
  const isDark = document.body.classList.contains("dark-mode");
  return {
    tickColor: isDark ? "#94a3b8" : "#64748b",
    gridColor: isDark ? "rgba(148, 163, 184, 0.1)" : "rgba(15, 23, 42, 0.06)",
    lineColor: isDark ? "#60a5fa" : "#2563eb",
    fillTop: isDark ? "rgba(59, 130, 246, 0.28)" : "rgba(37, 99, 235, 0.2)",
    pointBorder: isDark ? "#0f172a" : "#ffffff",
    tooltipBg: isDark ? "#0f172a" : "#1e293b",
  };
}

function updateChartColors() {
  if (!tempChartInstance) return;
  const theme = getChartTheme();
  const ctx = tempChartInstance.ctx;
  const gradient = ctx.createLinearGradient(0, 0, 0, 195);
  gradient.addColorStop(0, theme.fillTop);
  gradient.addColorStop(1, "rgba(37, 99, 235, 0)");

  const ds = tempChartInstance.data.datasets[0];
  ds.borderColor = theme.lineColor;
  ds.backgroundColor = gradient;
  ds.pointBackgroundColor = theme.lineColor;
  ds.pointBorderColor = theme.pointBorder;

  tempChartInstance.options.scales.x.ticks.color = theme.tickColor;
  tempChartInstance.options.scales.y.ticks.color = theme.tickColor;
  tempChartInstance.options.scales.y.grid.color = theme.gridColor;
  tempChartInstance.options.plugins.tooltip.backgroundColor = theme.tooltipBg;
  tempChartInstance.update();
}

function initChart() {
  const canvas = document.getElementById("tempChart");
  if (!canvas || typeof hourlyLabels === "undefined") return;

  const ctx = canvas.getContext("2d");
  const theme = getChartTheme();
  const gradient = ctx.createLinearGradient(0, 0, 0, 195);
  gradient.addColorStop(0, theme.fillTop);
  gradient.addColorStop(1, "rgba(37, 99, 235, 0)");

  tempChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: hourlyLabels,
      datasets: [
        {
          data: hourlyTemps.map((t) => toDisplayTemp(t, currentUnit)),
          borderColor: theme.lineColor,
          backgroundColor: gradient,
          fill: true,
          borderWidth: 2.5,
          tension: 0.4,
          pointRadius: 3.5,
          pointHoverRadius: 6,
          pointBackgroundColor: theme.lineColor,
          pointBorderColor: theme.pointBorder,
          pointBorderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          displayColors: false,
          backgroundColor: theme.tooltipBg,
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (ctxItem) => {
              const unitLabel = currentUnit.toUpperCase();
              const pop = typeof hourlyPops !== "undefined" ? hourlyPops[ctxItem.dataIndex] : null;
              return pop !== null ? `${ctxItem.parsed.y}°${unitLabel} · Rain ${pop}%` : `${ctxItem.parsed.y}°${unitLabel}`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: theme.tickColor, font: { size: 11 } },
        },
        y: {
          grid: { color: theme.gridColor },
          border: { display: false },
          ticks: {
            color: theme.tickColor,
            callback: (v) => `${v}°`,
            font: { size: 11 },
          },
        },
      },
    },
  });
}

const CLOUD_SHAPES = [
  '<svg class="cloud-svg" viewBox="0 0 260 105" xmlns="http://www.w3.org/2000/svg"><path d="M48 92h166c21 0 36-13 36-30 0-15-11-27-26-29-4-20-22-33-44-33-16 0-30 7-38 19-6-4-13-6-21-6-20 0-36 14-38 33-18 2-32 15-32 31 0 9 7 15 17 15h-20z"/></svg>',
  '<svg class="cloud-svg" viewBox="0 0 300 115" xmlns="http://www.w3.org/2000/svg"><path d="M52 100h198c23 0 40-14 40-33 0-17-14-31-32-33-5-21-25-34-49-34-18 0-34 8-43 21-8-6-18-9-29-9-23 0-41 16-43 37-20 2-35 16-35 33 0 10 8 18 19 18H52z"/></svg>',
  '<svg class="cloud-svg" viewBox="0 0 240 95" xmlns="http://www.w3.org/2000/svg"><path d="M36 84h168c19 0 32-12 32-27 0-14-10-25-24-27-5-18-22-30-42-30-15 0-28 7-35 18-7-4-15-6-24-6-18 0-33 13-35 30-15 2-27 13-27 27 0 9 7 15 17 15H36z"/></svg>',
];

function initWeatherScene() {
  const bg = document.querySelector(".background");
  if (!bg) return;

  const condition = (bg.dataset.weather || "clouds").toLowerCase();
  const isNight = bg.dataset.night === "true" || document.body.classList.contains("is-night");
  const wind = Math.max(0.6, Math.min(16, Number(bg.dataset.wind) || 3));
  const cloudCoverage = Math.max(10, Math.min(100, Number(bg.dataset.clouds) || 45));
  const speedFactor = 0.65 + (wind / 16) * 1.15;

  if (condition === "clear" && !isNight) {
    const sun = document.createElement("div");
    sun.className = "scene-sun";
    sun.innerHTML = '<span class="ray"></span>';
    bg.appendChild(sun);
  }

  if (isNight && ["clear", "clouds", "smoke", "haze", "mist"].includes(condition)) {
    const starLayer = document.createElement("div");
    starLayer.className = "night-stars";
    const starCount = condition === "clear" ? 36 : 18;
    for (let i = 0; i < starCount; i++) {
      const star = document.createElement("span");
      star.className = "star";
      const size = 1.5 + Math.random() * 1.8;
      star.style.width = `${size}px`;
      star.style.height = `${size}px`;
      star.style.top = `${Math.random() * 55}%`;
      star.style.left = `${Math.random() * 100}%`;
      star.style.animationDuration = `${2.5 + Math.random() * 3.5}s`;
      star.style.animationDelay = `-${Math.random() * 4}s`;
      starLayer.appendChild(star);
    }
    bg.appendChild(starLayer);
  }

  const cloudStage = document.createElement("div");
  cloudStage.className = "cloud-stage";

  let cloudCount = 4;
  let baseOpacity = 0.7;
  if (condition === "clear") {
    cloudCount = 2;
    baseOpacity = 0.42;
  } else if (["clouds", "rain", "drizzle", "thunderstorm", "snow"].includes(condition)) {
    cloudCount = Math.max(5, Math.round(4 + (cloudCoverage / 100) * 5));
    baseOpacity = 0.84;
  } else if (["smoke", "haze", "mist", "fog", "dust", "sand", "ash"].includes(condition)) {
    cloudCount = 5;
    baseOpacity = 0.65;
  }

  for (let i = 0; i < cloudCount; i++) {
    const depth = i % 3;
    const track = document.createElement("div");
    track.className = "cloud-track";

    const width = (depth === 0 ? 190 : depth === 1 ? 280 : 380) + Math.random() * 90;
    const glideDuration = (depth === 0 ? 60 : depth === 1 ? 44 : 30) / speedFactor;
    const waveDuration = (depth === 0 ? 9.5 : depth === 1 ? 7.2 : 5.5) / Math.max(0.85, speedFactor * 0.85);

    track.style.width = `${width}px`;
    track.style.top = `${4 + ((i * 12 + Math.random() * 7) % 68)}%`;
    track.style.opacity = `${(baseOpacity * (depth === 0 ? 0.5 : depth === 1 ? 0.75 : 0.92)).toFixed(2)}`;
    track.style.animationDuration = `${glideDuration.toFixed(1)}s`;
    track.style.animationDelay = `-${(Math.random() * glideDuration).toFixed(1)}s`;

    const wave = document.createElement("div");
    wave.className = "cloud-wave";
    wave.style.animationDuration = `${waveDuration.toFixed(1)}s`;
    wave.style.animationDelay = `-${(Math.random() * waveDuration).toFixed(1)}s`;
    wave.innerHTML = CLOUD_SHAPES[i % CLOUD_SHAPES.length];

    track.appendChild(wave);
    cloudStage.appendChild(track);
  }

  if (["smoke", "haze", "mist", "fog", "dust", "sand", "ash"].includes(condition)) {
    for (let i = 0; i < 3; i++) {
      const ribbon = document.createElement("div");
      ribbon.className = "haze-ribbon";
      ribbon.style.top = `${20 + i * 24}%`;
      ribbon.style.animationDuration = `${(12 + i * 3) / speedFactor}s`;
      ribbon.style.animationDelay = `-${i * 2.5}s`;
      cloudStage.appendChild(ribbon);
    }
  }

  bg.appendChild(cloudStage);

  if (["rain", "drizzle", "thunderstorm"].includes(condition)) {
    const rainLayer = document.createElement("div");
    rainLayer.className = "scene-rain";
    const dropCount = condition === "thunderstorm" ? 95 : condition === "drizzle" ? 40 : 75;
    for (let i = 0; i < dropCount; i++) {
      const drop = document.createElement("div");
      drop.className = "raindrop";
      drop.style.left = `${Math.random() * 100}vw`;
      drop.style.animationDuration = `${0.38 + Math.random() * 0.45}s`;
      drop.style.animationDelay = `-${Math.random() * 2}s`;
      rainLayer.appendChild(drop);
    }
    bg.appendChild(rainLayer);
  }

  if (condition === "snow") {
    const snowLayer = document.createElement("div");
    snowLayer.className = "scene-rain";
    for (let i = 0; i < 60; i++) {
      const flake = document.createElement("div");
      flake.className = "snowflake";
      const size = 2 + Math.random() * 3.5;
      flake.style.width = `${size}px`;
      flake.style.height = `${size}px`;
      flake.style.left = `${Math.random() * 100}vw`;
      flake.style.animationDuration = `${6 + Math.random() * 7}s`;
      flake.style.animationDelay = `-${Math.random() * 6}s`;
      snowLayer.appendChild(flake);
    }
    bg.appendChild(snowLayer);
  }
}
