"use strict";

/* ==========================================
   JARVIS MOBILE EDITION
   GEMINI AI + LIVE INTERNET + WEATHER
   VOICE + CAMERA + MEMORY + AGENT MODE
========================================== */

/* ========== 1. CONFIGURATION ========== */

const CONFIG = {
  MODELS: [
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
    "gemini-flash-latest"
  ],

  API_URL:
    "https://generativelanguage.googleapis.com/v1beta/models/",

  MEMORY_LIMIT: 12,
  TIMEOUT: 45000,
  DEFAULT_CITY: "Vijayawada",
  WEATHER_API: "https://api.open-meteo.com/v1/forecast",
  GEO_API: "https://geocoding-api.open-meteo.com/v1/search"
};

/* ========== 2. HTML ELEMENTS ========== */

const $ = id => document.getElementById(id);

const chat = $("chat");
const input = $("msg");
const form = $("chat-form");
const sendBtn = $("send");

const micBtn = $("mic-btn");
const camBtn = $("cam-btn");
const clearBtn = $("clear-btn");
const settingsBtn = $("settings-btn");
const agentBtn = $("agent-btn");
const imgInput = $("img-input");

const aiStatus = $("ai-status");
const networkStatus = $("network-status");
const voiceStatus = $("voice-status");
const memoryStatus = $("memory-status");
const agentStatus = $("agent-status");

/* ========== 3. VARIABLES ========== */

let API_KEY = "";
let MEMORY = [];
let activeModel = "";
let agentMode = true;
let busy = false;
let recognition = null;
let alarmTimer = null;

const MEMORY_KEY = "jarvis_memory";

/* ========== 4. API KEY ========== */

function requestAPIKey() {
  const key = prompt(
    "JARVIS SECURITY SYSTEM\n\nEnter your Gemini API Key:"
  );

  if (key && key.trim()) {
    API_KEY = key.trim();

    updateStatus(aiStatus, "READY", true);

    add("Gemini connection established. Systems ready, Boss.", "ai");
  } else {
    API_KEY = "";
    updateStatus(aiStatus, "WAITING", false);

    add("API key missing. Open Settings to connect Gemini.", "ai");
  }
}

/* ========== 5. STATUS SYSTEM ========== */

function updateStatus(element, message, success) {
  if (!element) return;

  element.textContent = "● " + message;
  element.className = success ? "ready" : "waiting";
}

function checkNetwork() {
  updateStatus(
    networkStatus,
    navigator.onLine ? "ONLINE" : "OFFLINE",
    navigator.onLine
  );
}

window.addEventListener("online", checkNetwork);
window.addEventListener("offline", checkNetwork);

/* ========== 6. CHAT DISPLAY ========== */

function add(messageText, type = "ai") {
  if (!chat) return null;

  const message = document.createElement("div");
  message.className = "message " + type;

  message.textContent =
    (type === "user" ? "YOU: " : "JARVIS: ") +
    String(messageText);

  chat.appendChild(message);
  chat.scrollTop = chat.scrollHeight;

  return message;
}

/* ========== 7. MEMORY SYSTEM ========== */

function loadMemory() {
  try {
    const stored = JSON.parse(
      localStorage.getItem(MEMORY_KEY) || "[]"
    );

    if (Array.isArray(stored)) {
      MEMORY = stored.filter(m =>
        m &&
        (m.role === "user" || m.role === "model") &&
        typeof m.text === "string"
      ).slice(-CONFIG.MEMORY_LIMIT);
    }

    MEMORY.forEach(m => {
      add(m.text, m.role === "user" ? "user" : "ai");
    });

    updateStatus(memoryStatus, "ACTIVE", true);

  } catch (error) {
    MEMORY = [];
    updateStatus(memoryStatus, "ERROR", false);
    console.error(error);
  }
}

function saveMemory() {
  MEMORY = MEMORY.slice(-CONFIG.MEMORY_LIMIT);

  try {
    localStorage.setItem(
      MEMORY_KEY,
      JSON.stringify(MEMORY)
    );

    updateStatus(memoryStatus, "ACTIVE", true);

  } catch (error) {
    updateStatus(memoryStatus, "ERROR", false);
  }
}

function remember(role, text) {
  MEMORY.push({ role, text });
  saveMemory();
}

/* ========== 8. VOICE OUTPUT ========== */

function speak(text) {
  if (!("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(
    String(text).slice(0, 4000)
  );

  speech.lang = "en-IN";
  speech.rate = 1;
  speech.pitch = 1;
  speech.volume = 1;

  window.speechSynthesis.speak(speech);
}

/* ========== 9. GEMINI API ========== */

async function fetchGemini(model, contents, useSearch = false) {
  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    CONFIG.TIMEOUT
  );

  try {
    const body = {
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 1200
      }
    };

    // Google Search grounding for live web information.
    if (useSearch) {
      body.tools = [
        { googleSearch: {} }
      ];
    }

    const response = await fetch(
      CONFIG.API_URL +
      model +
      ":generateContent?key=" +
      encodeURIComponent(API_KEY),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body),
        signal: controller.signal
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error?.message || "Gemini API request failed."
      );
    }

    const candidate = data.candidates?.[0];

    const answer = candidate?.content?.parts
      ?.filter(part => part.text)
      .map(part => part.text)
      .join("")
      .trim();

    if (!answer) {
      throw new Error("Gemini returned an empty response.");
    }

    activeModel = model;

    return {
      answer,
      grounding: candidate?.groundingMetadata || null
    };

  } finally {
    clearTimeout(timeout);
  }
}

/* ========== 10. MODEL FALLBACK ========== */

async function callGeminiWithContents(contents, useSearch = false) {
  let lastError;

  for (const model of CONFIG.MODELS) {
    try {
      return await fetchGemini(model, contents, useSearch);

    } catch (error) {
      lastError = error;

      console.warn(
        "Model failed:",
        model,
        error.message
      );
    }
  }

  throw new Error(
    "All Gemini models failed. " +
    (lastError?.message || "Check your API key and model access.")
  );
}

function extractSources(grounding) {
  if (!grounding?.groundingChunks) return [];

  const sources = [];

  for (const chunk of grounding.groundingChunks) {
    const web = chunk.web;

    if (web?.uri && web?.title) {
      if (!sources.some(s => s.uri === web.uri)) {
        sources.push({
          title: web.title,
          uri: web.uri
        });
      }
    }
  }

  return sources.slice(0, 5);
}

function formatSources(grounding) {
  const sources = extractSources(grounding);

  if (!sources.length) return "";

  return "\n\nSOURCES:\n" +
    sources.map((s, i) =>
      (i + 1) + ". " + s.title + "\n" + s.uri
    ).join("\n");
}

/* ========== 11. GEMINI CHAT BRAIN ========== */

async function callGemini(promptText, image = null, useSearch = false) {
  if (!API_KEY) {
    throw new Error("Gemini API key is missing.");
  }

  const contents = MEMORY
    .slice(-CONFIG.MEMORY_LIMIT)
    .map(m => ({
      role: m.role,
      parts: [{ text: m.text }]
    }));

  const userParts = [{
    text:
      "You are JARVIS, a helpful personal AI assistant. " +
      "Address the user as Boss when appropriate. " +
      "Reply clearly in English or Telugu according to the user's language. " +
      "Use current search information when available. " +
      "Never invent live information or claim an action happened if it did not.\n\n" +
      (promptText || "Analyze this image.")
  }];

  if (image) {
    userParts.push({
      inline_data: {
        mime_type: image.mime_type,
        data: image.data
      }
    });
  }

  contents.push({
    role: "user",
    parts: userParts
  });

  let result;

  try {
    result = await callGeminiWithContents(contents, useSearch);
  } catch (error) {
    // If search grounding is unavailable, retry without it.
    if (!useSearch) throw error;

    console.warn("Search grounding unavailable:", error.message);

    result = await callGeminiWithContents(contents, false);
  }

  const answer = result.answer + formatSources(result.grounding);

  remember("user", promptText || "Analyze this image.");
  remember("model", answer);

  return answer;
}

/* ========== 12. TIME TOOL ========== */

function getTime() {
  return "Current time: " +
    new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    });
}

/* ========== 13. DATE TOOL ========== */

function getDate() {
  return "Today's date: " +
    new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
}

/* ========== 14. WEATHER DESCRIPTION ========== */

function weatherDescription(code) {
  const descriptions = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing fog",
    51: "Light drizzle",
    53: "Drizzle",
    55: "Heavy drizzle",
    61: "Light rain",
    63: "Rain",
    65: "Heavy rain",
    71: "Light snow",
    73: "Snow",
    75: "Heavy snow",
    80: "Rain showers",
    81: "Moderate rain showers",
    82: "Heavy rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm with hail",
    99: "Heavy thunderstorm"
  };

  return descriptions[code] || "Unknown conditions";
}

/* ========== 15. CITY GEOCODING ========== */

async function findCity(city) {
  const url =
    CONFIG.GEO_API +
    "?name=" + encodeURIComponent(city) +
    "&count=1&language=en&format=json";

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Location search failed.");
  }

  const data = await response.json();
  const place = data.results?.[0];

  if (!place) {
    throw new Error("City not found: " + city);
  }

  return {
    name: place.name,
    country: place.country || "",
    latitude: place.latitude,
    longitude: place.longitude
  };
}

/* ========== 16. LIVE WEATHER TOOL ========== */

async function getWeather(city = CONFIG.DEFAULT_CITY) {
  const place = await findCity(city);

  const url =
    CONFIG.WEATHER_API +
    "?latitude=" + place.latitude +
    "&longitude=" + place.longitude +
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m" +
    "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
    "&timezone=auto";

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Weather service unavailable.");
  }

  const data = await response.json();
  const w = data.current;
  const daily = data.daily;

  if (!w) {
    throw new Error("Current weather data unavailable.");
  }

  return (
    "LIVE WEATHER REPORT\n\n" +
    "Location: " + place.name + ", " + place.country + "\n" +
    "Condition: " + weatherDescription(w.weather_code) + "\n" +
    "Temperature: " + w.temperature_2m + "°C\n" +
    "Feels like: " + w.apparent_temperature + "°C\n" +
    "Humidity: " + w.relative_humidity_2m + "%\n" +
    "Wind speed: " + w.wind_speed_10m + " km/h\n" +
    "Today's maximum: " + daily.temperature_2m_max[0] + "°C\n" +
    "Today's minimum: " + daily.temperature_2m_min[0] + "°C\n" +
    "Rain probability: " +
    daily.precipitation_probability_max[0] + "%\n\n" +
    "Updated: " + w.time
  );
}

/* ========== 17. NEWS TOOL ========== */

function getNews() {
  const url =
    "https://news.google.com/?hl=en-IN&gl=IN&ceid=IN:en";

  window.open(url, "_blank", "noopener,noreferrer");

  return "Opening Google News, Boss.";
}

/* ========== 18. CRYPTO TOOL ========== */

async function getCrypto() {
  const response = await fetch(
    "https://api.coingecko.com/api/v3/simple/price" +
    "?ids=bitcoin,ethereum&vs_currencies=usd,inr"
  );

  if (!response.ok) {
    throw new Error("Crypto price service unavailable.");
  }

  const data = await response.json();

  return (
    "CRYPTO PRICES\n\n" +
    "Bitcoin: $" + data.bitcoin.usd +
    " / ₹" + data.bitcoin.inr + "\n" +
    "Ethereum: $" + data.ethereum.usd +
    " / ₹" + data.ethereum.inr
  );
}

/* ========== 19. ALARM TOOL ========== */

function setAlarm(text) {
  const match = text.match(
    /(?:set|create)\s+(?:an?\s+)?alarm\s+(?:for|at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i
  );

  if (!match) {
    return "Say: Set alarm for 7:30 AM.";
  }

  let hours = Number(match[1]);
  const minutes = Number(match[2] || 0);
  const period = (match[3] || "").toLowerCase();

  if (
    minutes > 59 ||
    hours < 1 ||
    hours > (period ? 12 : 23)
  ) {
    return "Please provide a valid alarm time.";
  }

  if (period === "pm" && hours < 12) hours += 12;
  if (period === "am" && hours === 12) hours = 0;

  const target = new Date();
  target.setHours(hours, minutes, 0, 0);

  if (target <= new Date()) {
    target.setDate(target.getDate() + 1);
  }

  if (alarmTimer) clearTimeout(alarmTimer);

  alarmTimer = setTimeout(() => {
    add("Your scheduled alarm has arrived.", "ai");
    speak("Boss, your scheduled alarm has arrived.");
    alert("JARVIS ALARM!");
    alarmTimer = null;
  }, target.getTime() - Date.now());

  return "Alarm scheduled for " +
    target.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    }) +
    ". Keep this page open for the alarm.";
}

/* ========== 20. WEBSITE TOOL ========== */

function openWebsite(url, title) {
  const opened = window.open(
    url,
    "_blank",
    "noopener,noreferrer"
  );

  return opened
    ? "Opening " + title + ", Boss."
    : "Browser blocked the new tab. Allow pop-ups.";
}

/* ========== 21. INTERNET SEARCH ========== */

function needsLiveSearch(text) {
  return /\b(latest|today|currently|current news|live news|recent|right now|latest news|search internet|search web|internet search|web search|who won|stock price|current price|breaking news)\b/i.test(text);
}

function isWeatherRequest(text) {
  return /\b(weather|temperature|forecast|rain probability|will it rain)\b/i.test(text);
}

function getWeatherCity(text) {
  const match = text.match(
    /\b(?:weather|temperature|forecast)\s+(?:in|at|for|of)\s+(.+?)(?:[?.!,]|$)/i
  );

  return match
    ? match[1].trim()
    : CONFIG.DEFAULT_CITY;
}

/* ========== 22. DIRECT COMMANDS ========== */

async function handleTools(text) {
  const t = text.toLowerCase().trim();

  if (
    /^(?:please\s+)?(?:what is the )?(?:current )?time(?: now)?[.!?]*$/.test(t) ||
    /\b(tell me the time|what time is it)\b/.test(t)
  ) {
    return getTime();
  }

  if (
    /\b(today's date|today date|current date|what is the date)\b/.test(t)
  ) {
    return getDate();
  }

  if (isWeatherRequest(t)) {
    return await getWeather(getWeatherCity(text));
  }

  if (
    /\bset\s+(?:an?\s+)?alarm\b/i.test(text) ||
    /\bcreate\s+(?:an?\s+)?alarm\b/i.test(text)
  ) {
    return setAlarm(text);
  }

  if (/^(?:open|launch)\s+youtube$/i.test(text)) {
    return openWebsite("https://youtube.com", "YouTube");
  }

  if (/^(?:open|launch)\s+google$/i.test(text)) {
    return openWebsite("https://google.com", "Google");
  }

  if (/^(?:open|launch)\s+(?:youtube music|music)$/i.test(text)) {
    return openWebsite(
      "https://music.youtube.com/",
      "YouTube Music"
    );
  }

  if (/^(?:open|launch)\s+(?:maps|google maps)$/i.test(text)) {
    return openWebsite(
      "https://maps.google.com/",
      "Google Maps"
    );
  }

  if (/^(?:open|launch)\s+gmail$/i.test(text)) {
    return openWebsite(
      "https://mail.google.com/",
      "Gmail"
    );
  }

  if (/^(?:open|visit|go to)\s+https?:\/\/\S+$/i.test(text)) {
    try {
      const url = new URL(text.match(/https?:\/\/\S+/i)[0]);

      if (!["https:", "http:"].includes(url.protocol)) {
        return "Only HTTP and HTTPS links are allowed.";
      }

      return openWebsite(url.href, url.hostname);

    } catch (error) {
      return "Invalid website address.";
    }
  }

  const googleSearch = text.match(
    /^\s*(?:google\s+search|search\s+(?:on\s+)?google)(?:\s+for)?\s+(.+?)\s*$/i
  );

  if (googleSearch) {
    return openWebsite(
      "https://www.google.com/search?q=" +
      encodeURIComponent(googleSearch[1]),
      "Google search"
    );
  }

  const videoQuery = text.match(
    /^\s*(?:play|youtube(?:\s+search)?|search\s+(?:on\s+)?youtube)(?:\s+for)?\s+(.+?)\s*$/i
  );

  if (videoQuery) {
    return openWebsite(
      "https://www.youtube.com/results?search_query=" +
      encodeURIComponent(videoQuery[1]),
      "YouTube search"
    );
  }

  return null;
}

/* ========== 23. AGENT TOOLS ========== */

const AGENT_TOOLS = Object.freeze({
  time: async () => getTime(),
  date: async () => getDate(),
  weather: async () => getWeather(CONFIG.DEFAULT_CITY),
  news: async () => getNews(),
  crypto: async () => getCrypto()
});

function fallbackAgentToolPlan(goal) {
  const t = goal.toLowerCase();
  const selected = [];

  if (/\b(time|clock)\b/.test(t)) selected.push("time");
  if (/\b(date|day)\b/.test(t)) selected.push("date");
  if (/\b(weather|temperature|forecast)\b/.test(t)) selected.push("weather");
  if (/\b(news|headlines)\b/.test(t)) selected.push("news");
  if (/\b(crypto|bitcoin|btc|ethereum)\b/.test(t)) selected.push("crypto");

  return selected;
}

async function runAgent(goal) {
  add("Agent Mode activated.", "ai");
  add("Analyzing your request...", "ai");

  const toolsToRun = fallbackAgentToolPlan(goal);

  if (!toolsToRun.length) {
    return await callGemini(goal, null, needsLiveSearch(goal));
  }

  const results = {};

  for (const tool of toolsToRun) {
    add("Running " + tool.toUpperCase() + " tool...", "ai");

    try {
      results[tool] = await AGENT_TOOLS[tool]();
    } catch (error) {
      results[tool] = "Tool error: " + error.message;
    }
  }

  return await callGemini(
    "User request: " + goal +
    "\nActual tool results: " + JSON.stringify(results) +
    "\nSummarize these results clearly. Do not invent information."
  );
}

/* ========== 24. MAIN AGENT ENGINE ========== */

async function processRequest(text, image = null) {
  if (agentMode && !image) {
    const directResult = await handleTools(text);

    if (directResult !== null) {
      return directResult;
    }

    if (/\b(agent mode|run agent|use agent|briefing)\b/i.test(text)) {
      return await runAgent(text);
    }
  }

  return await callGemini(
    text,
    image,
    needsLiveSearch(text)
  );
}

/* ========== 25. MAIN MESSAGE SYSTEM ========== */

async function sendMessage(text, image = null) {
  text = String(text || "").trim();

  if ((!text && !image) || busy) return;

  if (!API_KEY) {
    add("API key missing. Open Settings to connect Gemini.", "ai");
    return;
  }

  busy = true;

  if (sendBtn) sendBtn.disabled = true;

  add(text || "Analyze this image.", "user");

  const loading = add("Processing request...", "ai");

  updateStatus(aiStatus, "THINKING", true);

  try {
    const answer = await processRequest(text, image);

    if (loading) {
      loading.textContent = "JARVIS: " + answer;
    }

    speak(answer);
    updateStatus(aiStatus, "READY", true);

  } catch (error) {
    console.error("JARVIS ERROR:", error);

    if (loading) {
      loading.textContent =
        "JARVIS ERROR: " +
        (error.name === "AbortError"
          ? "Request timed out. Try again."
          : error.message);
    }

    updateStatus(aiStatus, "ERROR", false);

  } finally {
    busy = false;

    if (sendBtn) sendBtn.disabled = false;
    if (input) input.focus();
  }
}

/* ========== 26. SEND BUTTON ========== */

if (form) {
  form.addEventListener("submit", event => {
    event.preventDefault();

    const text = input?.value.trim();

    if (!text) return;

    input.value = "";
    sendMessage(text);
  });
}

/* ========== 27. AGENT MODE BUTTON ========== */

if (agentBtn) {
  agentBtn.addEventListener("click", () => {
    agentMode = !agentMode;

    agentBtn.textContent = agentMode
      ? "🤖 AGENT MODE: ON"
      : "🤖 AGENT MODE: OFF";

    agentBtn.classList.toggle("active", agentMode);

    updateStatus(
      agentStatus,
      agentMode ? "ACTIVE" : "DISABLED",
      agentMode
    );

    add(
      agentMode
        ? "Agent Mode activated."
        : "Agent Mode disabled.",
      "ai"
    );
  });
}

/* ========== 28. VOICE INPUT ========== */

const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

if (SpeechRecognition && micBtn) {
  recognition = new SpeechRecognition();

  recognition.lang = "en-IN";
  recognition.continuous = false;
  recognition.interimResults = false;
   recognition.onstart = () => {
    micBtn.textContent = "🔴 LISTENING";
    updateStatus(voiceStatus, "LISTENING", true);
  };

  // One result handler only.
  recognition.onresult = event => {
    const spokenText =
      event.results[0][0].transcript.trim();

    if (input) input.value = spokenText;

    sendMessage(spokenText);
  };

  recognition.onerror = event => {
    add("Voice error: " + event.error, "ai");
    updateStatus(voiceStatus, "ERROR", false);
  };

  recognition.onend = () => {
    micBtn.textContent = "🎙 VOICE";
    updateStatus(voiceStatus, "READY", true);
  };

  micBtn.addEventListener("click", () => {
    try {
      recognition.start();
    } catch (error) {
      console.warn("Voice recognition already running.");
    }
  });
   } else {
  if (micBtn) micBtn.disabled = true;
  updateStatus(voiceStatus, "UNSUPPORTED", false);
}

/* ========== 29. CAMERA SYSTEM ========== */

if (camBtn && imgInput) {
  camBtn.addEventListener("click", () => {
    imgInput.click();
  });

  imgInput.addEventListener("change", async () => {
    const file = imgInput.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      add("Please select a valid image.", "ai");
      imgInput.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      add("Image must be smaller than 5 MB.", "ai");
      imgInput.value = "";
      return;
    }
     try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
          const result = String(reader.result);
          const comma = result.indexOf(",");

          if (comma < 0) {
            reject(new Error("Invalid image data."));
            return;
          }

          resolve(result.slice(comma + 1));
        };

        reader.onerror = () => {
          reject(new Error("Image reading failed."));
        };

        reader.readAsDataURL(file);
      });

      await sendMessage(
        "Analyze this image and explain what you see.",
        {
          mime_type: file.type,
          data: base64
        }
      );
        } catch (error) {
      add("Camera error: " + error.message, "ai");

    } finally {
      imgInput.value = "";
    }
  });
}

/* ========== 30. CLEAR CHAT ========== */

if (clearBtn) {
  clearBtn.addEventListener("click", () => {
    if (!confirm("Clear all Jarvis chat history?")) return;

    MEMORY = [];
    localStorage.removeItem(MEMORY_KEY);

    if (chat) chat.innerHTML = "";

    updateStatus(memoryStatus, "ACTIVE", true);

    add("Chat cleared. Systems ready.", "ai");
  });
}

/* ========== 31. SETTINGS ========== */
if (settingsBtn) {
  settingsBtn.addEventListener("click", () => {
    const key = prompt(
      "JARVIS SETTINGS\n\nEnter your Gemini API Key:",
      API_KEY
    );

    if (key && key.trim()) {
      API_KEY = key.trim();
      activeModel = "";

      updateStatus(aiStatus, "READY", true);
      add("API key updated for this session.", "ai");
    }
  });
}

/* ========== 32. QUICK COMMANDS ========== */

document.querySelectorAll("[data-command]")
  .forEach(button => {
    button.addEventListener("click", () => {
      sendMessage(button.dataset.command);
    });
  });
/* ========== 33. NETWORK STATUS ========== */

checkNetwork();

/* ========== 34. INITIALIZATION ========== */

function initializeJarvis() {
  loadMemory();

  updateStatus(agentStatus, "ACTIVE", true);

  if (!MEMORY.length) {
    add("Initializing systems... Welcome back, Boss.", "ai");
  }

  requestAPIKey();
}

initializeJarvis();

/* ==========================================
   END OF JARVIS MOBILE EDITION
========================================== */
