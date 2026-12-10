// ---------- DOM ----------
const $ = (s) => document.querySelector(s);
const form = $("#searchForm");
const input = $("#cityInput");
const loader = $("#loader");
const result = $("#result");
const errorBox = $("#error");
const favBox = $("#favorites");
const favList = $("#favList");
const favBtn = $("#favBtn");

// ---------- Weather codes: text + emoji + page theme ----------
const WEATHER = {
  0: { text: "Ясно", emoji: "☀️" },
  1: { text: "Преимущественно ясно", emoji: "🌤️" },
  2: { text: "Переменная облачность", emoji: "⛅" },
  3: { text: "Пасмурно", emoji: "☁️" },
  45: { text: "Туман", emoji: "🌫️" },
  48: { text: "Изморозь", emoji: "🌫️" },
  51: { text: "Лёгкая морось", emoji: "🌦️" },
  53: { text: "Морось", emoji: "🌦️" },
  55: { text: "Сильная морось", emoji: "🌧️" },
  56: { text: "Ледяная морось", emoji: "🌧️" },
  57: { text: "Сильная ледяная морось", emoji: "🌧️" },
  61: { text: "Лёгкий дождь", emoji: "🌦️" },
  63: { text: "Дождь", emoji: "🌧️" },
  65: { text: "Ливень", emoji: "🌧️" },
  66: { text: "Ледяной дождь", emoji: "🌧️" },
  67: { text: "Сильный ледяной дождь", emoji: "🌧️" },
  71: { text: "Лёгкий снег", emoji: "🌨️" },
  73: { text: "Снегопад", emoji: "❄️" },
  75: { text: "Сильный снегопад", emoji: "❄️" },
  77: { text: "Снежные зёрна", emoji: "🌨️" },
  80: { text: "Ливневый дождь", emoji: "🌧️" },
  81: { text: "Сильный ливневый дождь", emoji: "🌧️" },
  82: { text: "Очень сильный ливень", emoji: "🌧️" },
  85: { text: "Снегопад с порывами", emoji: "🌨️" },
  86: { text: "Сильный снегопад с порывами", emoji: "❄️" },
  95: { text: "Гроза", emoji: "⛈️" },
  96: { text: "Гроза с градом", emoji: "⛈️" },
  99: { text: "Сильная гроза с градом", emoji: "⛈️" },
};

const RAIN = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82];
const SNOW = [71, 73, 75, 77, 85, 86];
const STORM = [95, 96, 99];

function themeFor(code, isDay) {
  if (STORM.includes(code)) return "storm";
  if (RAIN.includes(code)) return "rain";
  if (SNOW.includes(code)) return "snow";
  if (code === 45 || code === 48) return "fog";
  if (code === 3 || code === 2) return "cloudy";
  return isDay ? "clear-day" : "clear-night";
}

// ---------- Storage (favorites, last city) ----------
const FAV_KEY = "weather:favorites";
const LAST_KEY = "weather:last";

function readJSON(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: app still works, just without saving */
  }
}

let favorites = readJSON(FAV_KEY, []);
let currentPlace = null;

const placeId = (p) => `${Number(p.latitude).toFixed(2)},${Number(p.longitude).toFixed(2)}`;
const isFavorite = (p) => favorites.some((f) => placeId(f) === placeId(p));

function toggleFavorite() {
  if (!currentPlace) return;
  if (isFavorite(currentPlace)) {
    favorites = favorites.filter((f) => placeId(f) !== placeId(currentPlace));
  } else {
    favorites.push({ ...currentPlace });
  }
  writeJSON(FAV_KEY, favorites);
  renderFavorites();
}

function renderFavorites() {
  favList.textContent = "";
  favBox.classList.toggle("hidden", favorites.length === 0);

  favorites.forEach((place) => {
    const chip = document.createElement("span");
    chip.className = "chip";

    const go = document.createElement("button");
    go.type = "button";
    go.className = "chip-go";
    go.textContent = place.name;
    go.addEventListener("click", () => loadWeather(place));

    const del = document.createElement("button");
    del.type = "button";
    del.className = "chip-del";
    del.textContent = "×";
    del.setAttribute("aria-label", `Убрать ${place.name} из избранного`);
    del.addEventListener("click", () => {
      favorites = favorites.filter((f) => placeId(f) !== placeId(place));
      writeJSON(FAV_KEY, favorites);
      renderFavorites();
    });

    chip.append(go, del);
    favList.appendChild(chip);
  });

  const fav = currentPlace && isFavorite(currentPlace);
  favBtn.setAttribute("aria-pressed", String(!!fav));
  favBtn.textContent = fav ? "★ В избранном" : "☆ В избранное";
}

favBtn.addEventListener("click", toggleFavorite);

// ---------- Search ----------
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const city = input.value.trim();
  if (!city) {
    showError("Введите название города");
    return;
  }
  loadByCity(city);
});

async function loadByCity(city) {
  try {
    toggleLoading(true);
    hideError();

    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      city
    )}&count=1&language=ru&format=json`;
    const geoRes = await fetch(geoUrl);
    if (!geoRes.ok) throw new Error("Ошибка геокодинга");

    const geoData = await geoRes.json();
    const p = geoData?.results?.[0];
    if (!p) throw new Error("Город не найден");

    await fetchAndRender({
      name: p.name,
      country: p.country,
      latitude: p.latitude,
      longitude: p.longitude,
    });
  } catch (err) {
    showError(err.message || "Что-то пошло не так");
  } finally {
    toggleLoading(false);
  }
}

// Load by saved coordinates (favorites, last city): no geocoding needed
async function loadWeather(place) {
  try {
    toggleLoading(true);
    hideError();
    await fetchAndRender(place);
  } catch (err) {
    showError(err.message || "Что-то пошло не так");
  } finally {
    toggleLoading(false);
  }
}

async function fetchAndRender(place) {
  const wUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max` +
    `&wind_speed_unit=ms&timezone=auto`;

  const wRes = await fetch(wUrl);
  if (!wRes.ok) throw new Error("Не удалось получить погоду");
  const wData = await wRes.json();

  currentPlace = place;
  writeJSON(LAST_KEY, place);

  renderCurrent(place, wData.current, wData.timezone);
  renderOutfit(wData.current, wData.daily);
  renderForecast(wData.daily);
  renderFavorites();
}

// ---------- Rendering ----------
function renderCurrent(place, current, tz) {
  const code = current?.weather_code;
  const wm = WEATHER[code] || { text: "Неизвестно", emoji: "❔" };

  document.body.dataset.theme = themeFor(code, current?.is_day !== 0);

  $("#cityName").textContent = `${place.name}${place.country ? ", " + place.country : ""}`;
  $("#temperature").textContent =
    current?.temperature_2m != null ? Math.round(current.temperature_2m) + "°" : "—";
  $("#weatherText").textContent = wm.text;
  $("#weatherEmoji").textContent = wm.emoji;
  $("#feels").textContent =
    current?.apparent_temperature != null ? Math.round(current.apparent_temperature) + "°C" : "—";
  $("#wind").textContent = current?.wind_speed_10m ?? "—";
  $("#humidity").textContent = current?.relative_humidity_2m ?? "—";
  $("#timezone").textContent = tz ?? "—";
  $("#updated").textContent = new Date().toLocaleString("ru-RU");

  result.classList.remove("hidden");
}

// What to wear: based on "feels like" temperature, wind, precipitation, sun
function renderOutfit(current, daily) {
  const feels = current?.apparent_temperature ?? current?.temperature_2m;
  if (feels == null) {
    $("#wearMain").textContent = "Нет данных, чтобы подсказать одежду.";
    $("#wearTags").textContent = "";
    return;
  }

  const code = current.weather_code;
  const wind = current.wind_speed_10m ?? 0;
  const pop = daily?.precipitation_probability_max?.[0] ?? 0;
  const uv = daily?.uv_index_max?.[0] ?? 0;
  const sunny = code <= 1 && current.is_day !== 0;

  let main;
  if (feels <= -15) main = "Очень холодно: пуховик, термобельё, тёплая шапка и варежки.";
  else if (feels <= -5) main = "Холодно: зимняя куртка, свитер, шапка и перчатки.";
  else if (feels <= 5) main = "Прохладно: тёплая куртка или пальто и закрытая обувь.";
  else if (feels <= 12) main = "Свежо: лёгкая куртка или плотная толстовка.";
  else if (feels <= 18) main = "Умеренно: кофта или лёгкая куртка поверх футболки.";
  else if (feels <= 25) main = "Тепло: футболка и лёгкие брюки или джинсы.";
  else if (feels <= 30) main = "Жарко: лёгкая одежда из натуральных тканей, можно шорты.";
  else main = "Очень жарко: свободная лёгкая одежда светлых цветов.";

  const tags = [];
  if (feels <= 0) tags.push("🧣 Шарф", "🧤 Перчатки");
  if (feels <= -5) tags.push("🧢 Шапка");
  if (RAIN.includes(code) || pop >= 50) tags.push("☂️ Зонт");
  if (RAIN.includes(code)) tags.push("🥾 Непромокаемая обувь");
  if (SNOW.includes(code)) tags.push("🥾 Зимняя обувь на нескользкой подошве");
  if (wind >= 8 && feels > 5) tags.push("🧥 Ветровка");
  if (wind >= 8 && feels <= 5) tags.push("💨 Куртка, защищающая от ветра");
  if ((sunny && feels >= 18) || uv >= 6) tags.push("🕶️ Очки и крем от солнца");
  if (feels >= 28) tags.push("🧢 Головной убор", "💧 Вода с собой");

  const list = $("#wearTags");
  list.textContent = "";
  $("#wearMain").textContent = main;

  tags.forEach((t) => {
    const li = document.createElement("li");
    li.textContent = t;
    list.appendChild(li);
  });

  if (STORM.includes(code)) {
    const li = document.createElement("li");
    li.className = "warn";
    li.textContent = "⚠️ Гроза: лучше остаться в помещении";
    list.appendChild(li);
  }
}

function renderForecast(daily) {
  const box = $("#forecast");
  box.textContent = "";
  if (!daily?.time?.length) return;

  const days = Math.min(daily.time.length, 5);
  const lows = daily.temperature_2m_min.slice(0, days);
  const highs = daily.temperature_2m_max.slice(0, days);
  const lo = Math.min(...lows);
  const hi = Math.max(...highs);
  const span = hi - lo || 1;

  for (let i = 0; i < days; i++) {
    const d = new Date(daily.time[i] + "T00:00");
    const wm = WEATHER[daily.weather_code?.[i]] || { text: "—", emoji: "❔" };
    const left = ((lows[i] - lo) / span) * 100;
    const width = Math.max(((highs[i] - lows[i]) / span) * 100, 4);

    const row = document.createElement("div");
    row.className = "day";
    row.innerHTML = `
      <div class="name">${i === 0 ? "Сегодня" : d.toLocaleDateString("ru-RU", { weekday: "short" })}
        <small>${d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}</small></div>
      <div class="emoji">${wm.emoji}</div>
      <div class="text">${wm.text}</div>
      <div class="range"><span style="left:${left}%;width:${width}%"></span></div>
      <div class="temps"><i>${Math.round(lows[i])}°</i> / <b>${Math.round(highs[i])}°</b></div>
    `;
    box.appendChild(row);
  }
}

// ---------- UI state ----------
function toggleLoading(v) {
  loader.classList.toggle("hidden", !v);
  if (v) result.classList.add("hidden");
}
function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove("hidden");
}
function hideError() {
  errorBox.textContent = "";
  errorBox.classList.add("hidden");
}

// ---------- Start ----------
renderFavorites();
const last = readJSON(LAST_KEY, null);
if (last?.latitude != null && last?.longitude != null) loadWeather(last);
else loadByCity("Bishkek");
