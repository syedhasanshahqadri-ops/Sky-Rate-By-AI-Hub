/* ----------------------------------------------------
   SKYRATE - CORE SCRIPT CONTROLLER (ALARMS REMOVED)
   Created by Syed Hasan Shah (AI HUB)
---------------------------------------------------- */

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNavigation();
  initWeather();
  initCurrency();
  initNamaz();
  initPWA();
});

/* --- THEME HANDLING --- */
function initTheme() {
  const themeToggle = document.getElementById('theme-toggle');
  const mobileThemeToggle = document.getElementById('mobile-theme-toggle');
  const html = document.documentElement;

  const savedTheme = localStorage.getItem('skyrate_theme') || 'dark';
  html.setAttribute('data-theme', savedTheme);
  updateThemeIcons(savedTheme);

  function toggle() {
    const current = html.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('skyrate_theme', next);
    updateThemeIcons(next);
  }

  if (themeToggle) themeToggle.addEventListener('click', toggle);
  if (mobileThemeToggle) mobileThemeToggle.addEventListener('click', toggle);
}

function updateThemeIcons(theme) {
  const iconClass = theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
  document.querySelectorAll('#theme-toggle i, #mobile-theme-toggle i').forEach(icon => {
    icon.className = iconClass;
  });
}

/* --- NAVIGATION SYSTEM --- */
function initNavigation() {
  const navBtns = document.querySelectorAll('.nav-btn, .b-nav-btn');
  const sections = document.querySelectorAll('.app-section');

  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-target');
      
      navBtns.forEach(b => {
        if (b.getAttribute('data-target') === targetId) b.classList.add('active');
        else b.classList.remove('active');
      });

      sections.forEach(sec => {
        if (sec.id === targetId) sec.classList.add('active');
        else sec.classList.remove('active');
      });

      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (targetId === 'map-section' && window.leafletMap) {
        setTimeout(() => window.leafletMap.invalidateSize(), 200);
      }
    });
  });
}

/* --- 1. WEATHER DASHBOARD (Timezone & Timestamp Hourly Match) --- */
let weatherAbortController = null;

async function initWeather() {
  const searchInput = document.getElementById('city-search-input');
  const searchBtn = document.getElementById('city-search-btn');
  const geoBtn = document.getElementById('geo-locate-btn');

  fetchWeatherByCoords(24.8607, 67.0011, 'Karachi', 'Pakistan');

  if (searchBtn && searchInput) {
    searchBtn.addEventListener('click', () => {
      const query = searchInput.value.trim();
      if (query) searchCityCoords(query);
    });
    searchInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') searchBtn.click();
    });
  }

  if (geoBtn) geoBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showWeatherError('Location is not supported by this browser. Search for a city instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => fetchWeatherByCoords(pos.coords.latitude, pos.coords.longitude, 'Current Location', ''),
      () => showWeatherError('Could not get your location. Allow location access or search for a city.'),
      { timeout: 10000, maximumAge: 300000 }
    );
  });
}

async function searchCityCoords(cityName) {
  const loading = document.getElementById('weather-loading');
  if (loading) loading.classList.remove('hidden');
  hideWeatherError();
  try {
    const params = new URLSearchParams({ name: cityName, count: '5', language: 'en', format: 'json' });
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
    if (!res.ok) throw new Error(`City lookup failed (HTTP ${res.status}).`);
    const data = await res.json();
    if (!data.results?.length) throw new Error(`No matching city found for “${cityName}”. Check the spelling and try again.`);
    const loc = data.results[0];
    await fetchWeatherByCoords(loc.latitude, loc.longitude, loc.name, [loc.admin1, loc.country].filter(Boolean).join(', '));
  } catch (error) {
    if (error.name !== 'AbortError') {
      console.error('Geocoding error:', error);
      showWeatherError(error.message || 'Could not find that city. Please try again.');
    }
  } finally {
    if (loading) loading.classList.add('hidden');
  }
}

function hideWeatherError() {
  const error = document.getElementById('weather-error');
  if (error) {
    error.textContent = ''; 
    error.classList.add('hidden');
  }
}

function showWeatherError(message) {
  const error = document.getElementById('weather-error');
  if (error) {
    error.textContent = message;
    error.classList.remove('hidden');
  }
}

async function fetchWeatherByCoords(lat, lon, cityName, countryName) {
  if (weatherAbortController) weatherAbortController.abort();
  const controller = new AbortController();
  weatherAbortController = controller;
  const loading = document.getElementById('weather-loading');
  if (loading) loading.classList.remove('hidden');
  hideWeatherError();

  try {
    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,surface_pressure',
      hourly: 'temperature_2m,weather_code',
      daily: 'temperature_2m_max,temperature_2m_min,sunrise,sunset,weather_code',
      timezone: 'auto',
      forecast_days: '7'
    });
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`Weather service returned HTTP ${res.status}.`);
    const data = await res.json();
    if (!data.current || !data.hourly || !data.daily) throw new Error(data.reason || 'Weather data is unavailable for this location.');

    document.getElementById('w-city').textContent = cityName;
    document.getElementById('w-country').textContent = countryName;
    document.getElementById('w-temp').textContent = Math.round(data.current.temperature_2m);
    document.getElementById('w-feels').textContent = Math.round(data.current.apparent_temperature) + '°C';
    document.getElementById('w-humidity').textContent = data.current.relative_humidity_2m + '%';
    document.getElementById('w-wind').textContent = data.current.wind_speed_10m + ' km/h';
    document.getElementById('w-pressure').textContent = (data.current.surface_pressure || 1013) + ' hPa';

    const code = data.current.weather_code;
    const cond = getWeatherConditionText(code);
    document.getElementById('w-condition').textContent = cond.text;
    document.getElementById('w-icon').className = cond.icon;

    if (data.daily.sunrise?.[0]) {
      document.getElementById('w-sunrise').textContent = formatTimeStr(data.daily.sunrise[0]);
      document.getElementById('w-sunset').textContent = formatTimeStr(data.daily.sunset[0]);
    }

    const tz = data.timezone || 'UTC';
    const localParts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const parts = Object.fromEntries(localParts.map(part => [part.type, part.value]));
    const nowIsoPrefix = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}`;
    let startIndex = data.hourly.time.findIndex(time => time.startsWith(nowIsoPrefix));
    if (startIndex < 0) startIndex = 0;

    const hourlyScroll = document.getElementById('hourly-scroll');
    hourlyScroll.innerHTML = ''; 
    for (let i = startIndex; i < startIndex + 24 && i < data.hourly.time.length; i++) {
      const temp = Math.round(data.hourly.temperature_2m[i] ?? 0);
      const timeStr = data.hourly.time[i].split('T')[1] || ''; 
      const icon = getWeatherConditionText(data.hourly.weather_code[i] ?? 0).icon;
      hourlyScroll.innerHTML += `<div class="hourly-item"><span>${timeStr}</span><i class="${icon}" style="margin: 8px 0; color: var(--champagne);"></i><strong>${temp}°C</strong></div>`;
    }

    const weeklyList = document.getElementById('weekly-forecast-list');
    weeklyList.innerHTML = ''; 
    for (let i = 0; i < 7 && i < data.daily.temperature_2m_max.length; i++) {
      const max = Math.round(data.daily.temperature_2m_max[i]);
      const min = Math.round(data.daily.temperature_2m_min[i]);
      const dateStr = new Date(`${data.daily.time[i]}T12:00:00`).toLocaleDateString('en', { weekday: 'short', timeZone: tz });
      weeklyList.innerHTML += `<div class="weekly-item"><span>${dateStr}</span><span>${min}° / ${max}°</span></div>`;
    }
  } catch (error) {
    if (error.name !== 'AbortError') {
      console.error('Weather fetch error:', error);
      showWeatherError(error.message || 'Weather could not be loaded. Check your internet connection and try again.');
    }
  } finally {
    if (weatherAbortController === controller && loading) loading.classList.add('hidden');
  }
}

function getWeatherConditionText(code) {
  if (code === 0) return { text: 'Clear Sky', icon: 'fa-solid fa-sun' };
  if ([1, 2, 3].includes(code)) return { text: 'Partly Cloudy', icon: 'fa-solid fa-cloud-sun' };
  if ([45, 48].includes(code)) return { text: 'Foggy', icon: 'fa-solid fa-smog' };
  if ([51, 53, 55, 56, 57, 61, 63, 65].includes(code)) return { text: 'Rain', icon: 'fa-solid fa-cloud-rain' };
  if ([71, 73, 75, 77].includes(code)) return { text: 'Snow', icon: 'fa-solid fa-snowflake' };
  if ([95, 96, 99].includes(code)) return { text: 'Thunderstorm', icon: 'fa-solid fa-bolt' };
  return { text: 'Fair', icon: 'fa-solid fa-cloud' };
}

function formatTimeStr(isoStr) {
  if (!isoStr) return '--:--';
  return isoStr.split('T')[1] || isoStr;
}

/* --- 2. CURRENCY CONVERTER --- */
let exchangeRatesData = {};
async function initCurrency() {
  const fromSelect = document.getElementById('conv-from');
  const toSelect = document.getElementById('conv-to');
  const amountInput = document.getElementById('conv-amount');
  const swapBtn = document.getElementById('conv-swap');
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD'); if (!res.ok) throw new Error(`Currency service returned HTTP ${res.status}.`); const data = await res.json(); exchangeRatesData = data.rates || {}; Object.keys(exchangeRatesData).forEach(cur => { fromSelect.innerHTML += `<option value="${cur}">${cur}</option>`; toSelect.innerHTML += `<option value="${cur}">${cur}</option>`; });
    fromSelect.value = 'USD'; toSelect.value = 'EUR'; fromSelect.addEventListener('change', convertCurrency); toSelect.addEventListener('change', convertCurrency); amountInput.addEventListener('input', convertCurrency); swapBtn.addEventListener('click', () => { const temp = fromSelect.value; fromSelect.value = toSelect.value; toSelect.value = temp; convertCurrency(); });
    document.querySelectorAll('.chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        amountInput.value = btn.getAttribute('data-val');
        convertCurrency();
      });
    });

    convertCurrency();
    renderPopularRates();
  } catch (e) {
    console.error('Currency error:', e);
  }
}

function convertCurrency() {
  const amount = parseFloat(document.getElementById('conv-amount').value) || 0;
  const from = document.getElementById('conv-from').value;
  const to = document.getElementById('conv-to').value;

  if (!exchangeRatesData[from] || !exchangeRatesData[to]) return;

  const rateInUSD = amount / exchangeRatesData[from];
  const converted = rateInUSD * exchangeRatesData[to];
  const singleRate = (1 / exchangeRatesData[from]) * exchangeRatesData[to];

  document.getElementById('conv-result-display').textContent = `${converted.toFixed(2)} ${to}`;
  document.getElementById('conv-rate-display').textContent = `1 ${from} = ${singleRate.toFixed(4)} ${to}`;
}

function renderPopularRates() {
  const grid = document.getElementById('popular-rates-grid');
  const populars = ['EUR', 'GBP', 'SAR', 'AED', 'INR', 'CAD'];
  grid.innerHTML = '';
  populars.forEach(cur => {
    if (exchangeRatesData[cur]) {
      grid.innerHTML += `
        <div class="popular-item">
          <span>USD to ${cur}</span>
          <strong>${exchangeRatesData[cur].toFixed(2)}</strong>
        </div>
      `;
    }
  });
}

/* --- 3. NAMAZ, PRAYER COUNTDOWN & QIBLA --- */
let countdownInterval = null;

function initNamaz() {
  const cityBtn = document.getElementById('namaz-city-btn');
  const cityInput = document.getElementById('namaz-city-input');

  fetchPrayerTimes('Mecca');

  cityBtn.addEventListener('click', () => {
    const city = cityInput.value.trim();
    if (city) fetchPrayerTimes(city);
  });

  initQiblaCompass();
}

async function fetchPrayerTimes(city) {
  try {
    const now = new Date();
    const dateFormatted = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
    const res = await fetch(`https://api.aladhan.com/v1/timingsByCity/${dateFormatted}?city=${encodeURIComponent(city)}&country=&method=2`);
    const data = await res.json();
    if (data.code === 200) {
      const timings = data.data.timings;
      const tz = data.data.meta?.timezone || 'UTC';
      startPrayerCountdown(timings, tz);
    }
  } catch (e) {
    console.error('Prayer times fetch error:', e);
  }
}

function startPrayerCountdown(timings, timezone) {
  if (countdownInterval) clearInterval(countdownInterval);

  // Exclude Sunrise from active prayer countdown
  const prayers = [
    { name: 'Fajr', time: timings.Fajr },
    { name: 'Dhuhr', time: timings.Dhuhr },
    { name: 'Asr', time: timings.Asr },
    { name: 'Maghrib', time: timings.Maghrib },
    { name: 'Isha', time: timings.Isha }
  ];

  function update() {
    const tzDateStr = new Date().toLocaleString('en-US', { timeZone: timezone });
    const tzDate = new Date(tzDateStr);
    const currentMins = tzDate.getHours() * 60 + tzDate.getMinutes() + tzDate.getSeconds() / 60;

    let nextPrayer = prayers[0];
    let nextMins = parseTimeToMinutes(nextPrayer.time);
    let isTomorrow = false;

    for (let p of prayers) {
      const pMins = parseTimeToMinutes(p.time);
      if (pMins > currentMins) {
        nextPrayer = p;
        nextMins = pMins;
        break;
      }
    }

    if (nextMins <= currentMins) {
      isTomorrow = true;
      nextMins = parseTimeToMinutes(prayers[0].time) + 24 * 60;
    }

    const diffSecs = Math.max(0, Math.floor((nextMins - currentMins) * 60));
    const h = Math.floor(diffSecs / 3600);
    const m = Math.floor((diffSecs % 3600) / 60);
    const s = diffSecs % 60;

    document.getElementById('next-prayer-name').textContent = nextPrayer.name + (isTomorrow ? ' (Tomorrow)' : '');
    document.getElementById('next-prayer-countdown').textContent = 
      `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

    renderCompletePrayerListUI(timings, nextPrayer.name);
  }

  update();
  countdownInterval = setInterval(update, 1000);
}

function parseTimeToMinutes(tStr) {
  if (!tStr) return 0;
  const [h, m] = tStr.split(':').map(Number);
  return h * 60 + m;
}

function renderCompletePrayerListUI(timings, activeName) {
  const list = document.getElementById('prayer-list');
  const allList = [
    { name: 'Fajr', time: timings.Fajr },
    { name: 'Sunrise', time: timings.Sunrise },
    { name: 'Dhuhr', time: timings.Dhuhr },
    { name: 'Asr', time: timings.Asr },
    { name: 'Maghrib', time: timings.Maghrib },
    { name: 'Isha', time: timings.Isha }
  ];

  list.innerHTML = '';
  allList.forEach(p => {
    const isActive = p.name === activeName ? 'active-prayer' : '';
    list.innerHTML += `
      <div class="prayer-item ${isActive}">
        <strong>${p.name}</strong>
        <span>${p.time}</span>
      </div>
    `;
  });
}

function initQiblaCompass() {
  const compassNeedle = document.getElementById('compass-needle');
  const bearingEl = document.getElementById('qibla-bearing');
  const statusEl = document.getElementById('compass-status');
  const enableBtn = document.getElementById('enable-compass');

  const kaabaLat = 21.4225 * Math.PI / 180;
  const kaabaLon = 39.8262 * Math.PI / 180;
  let qiblaBearing = 0;

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(pos => {
      const userLat = pos.coords.latitude * Math.PI / 180;
      const userLon = pos.coords.longitude * Math.PI / 180;

      const y = Math.sin(kaabaLon - userLon);
      const x = Math.cos(userLat) * Math.tan(kaabaLat) - Math.sin(userLat) * Math.cos(kaabaLon - userLon);
      qiblaBearing = Math.atan2(y, x) * 180 / Math.PI;
      qiblaBearing = (qiblaBearing + 360) % 360;

      bearingEl.textContent = `${qiblaBearing.toFixed(1)}°`;
      compassNeedle.style.transform = `rotate(${qiblaBearing}deg)`;
    });
  }

  let orientationListenerActive = false;

  enableBtn.addEventListener('click', () => {
    if (window.DeviceOrientationEvent) {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then(response => {
          if (response === 'granted') {
            attachOrientationListener(compassNeedle, statusEl, qiblaBearing);
          } else {
            statusEl.textContent = 'Sensor permission denied.';
          }
        }).catch(console.error);
      } else {
        if (!orientationListenerActive) {
          attachOrientationListener(compassNeedle, statusEl, qiblaBearing);
          orientationListenerActive = true;
        }
      }
    } else {
      statusEl.textContent = 'Device orientation not supported.';
    }
  });
}

function attachOrientationListener(needle, statusEl, qiblaBearing) {
  window.addEventListener('deviceorientation', (e) => {
    let heading = e.alpha || 0;
    if (e.webkitCompassHeading !== undefined) {
      heading = e.webkitCompassHeading;
    }
    const relativeAngle = (qiblaBearing - heading + 360) % 360;
    needle.style.transform = `rotate(${relativeAngle}deg)`;
    statusEl.textContent = `Heading: ${heading.toFixed(0)}° | Qibla Relative: ${relativeAngle.toFixed(0)}°`;
  }, { passive: true });
}

/* --- PWA REGISTRATION --- */
function initPWA() {
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .catch(err => console.error('Service worker registration failed:', err));
  }

  let deferredPrompt = null;
  const installButtons = document.querySelectorAll('#install-btn, #mobile-install-btn');
  const isInstalled = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  if (isInstalled) {
    installButtons.forEach(button => button.classList.add('hidden'));
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredPrompt = event;
    installButtons.forEach(button => button.classList.remove('hidden'));
  });

  installButtons.forEach(button => {
    button.addEventListener('click', async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          installButtons.forEach(installButton => installButton.classList.add('hidden'));
        }
        deferredPrompt = null;
        return;
      }

      const isAppleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (isAppleMobile) {
        alert('To install SkyRate, tap the Share button in Safari, then choose “Add to Home Screen”.');
      } else {
        alert('To install SkyRate, use your browser menu and choose “Install app” or “Add to Home screen”. If that option is missing, open this site over HTTPS in a supported browser.');
      }
    });
  });

  window.addEventListener('appinstalled', () => {
    installButtons.forEach(button => button.classList.add('hidden'));
    deferredPrompt = null;
  });
}
