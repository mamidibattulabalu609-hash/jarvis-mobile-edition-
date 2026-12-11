"use strict";

/* ==========================================
   J.A.R.V.I.S MOBILE EDITION
   GEMINI AI + ADVANCED AGENT MODE
   VOICE + CAMERA + MEMORY + TOOLS
========================================== */

/* ========== 1. CONFIGURATION ========== */

const CONFIG = {
  MODELS: [
    "gemini-3.5-flash-lite",
    "gemini-flash-latest",
    "gemini-3.6-flash"
  ],

  API_URL:
    "https://generativelanguage.googleapis.com/v1beta/models/",

  MEMORY_LIMIT: 12,
  TIMEOUT: 45000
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

// API key exists only in page memory.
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
    "J.A.R.V.I.S SECURITY SYSTEM\n\nEnter your Gemini API Key:"
  );

  if (key && key.trim()) {
    API_KEY = key.trim();

    updateStatus(aiStatus, "READY", true);

    add(
      "Gemini API key received. AI engine ready, Boss.",
      "ai"
    );
  } else {
    API_KEY = "";

    updateStatus(aiStatus, "WAITING", false);

    add(
      "API key not entered. Open Settings to connect Gemini.",
      "ai"
    );
  }
}

/* ========== 5. STATUS SYSTEM ========== */

function updateStatus(element, message, success) {
  if (!element) return;

  element.textContent = "● " + message;

  element.className = success
    ? "ready"
    : "waiting";
}

function checkNetwork() {
  updateStatus(
    networkStatus,
    navigator.onLine ? "READY" : "OFFLINE",
    navigator.onLine
  );
}

window.addEventListener("online", checkNetwork);
window.addEventListener("offline", checkNetwork);

/* ========== 6. CHAT DISPLAY ========== */

function add(text, type = "ai") {
  if (!chat) return null;

  const message = document.createElement("div");

  message.className = "message " + type;

  message.textContent =
    (type === "user" ? "YOU: " : "J.A.R.V.I.S: ") +
    String(text);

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
      add(
        m.text,
        m.role === "user" ? "user" : "ai"
      );
    });

    updateStatus(memoryStatus, "ACTIVE", true);

  } catch (error) {
    MEMORY = [];

    updateStatus(memoryStatus, "ERROR", false);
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
    console.error(error);
  }
}

function remember(role, text) {
  MEMORY.push({
    role: role,
    text: text
  });

  saveMemory();
}

/* ========== 8. VOICE OUTPUT ========== */

function speak(text) {
  if (!window.speechSynthesis) return;

  speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(text);

  speech.lang = "en-IN";
  speech.rate = 1;
  speech.pitch = 1;
  speech.volume = 1;

  speechSynthesis.speak(speech);
}

/* ========== 9. GEMINI API REQUEST ========== */

async function fetchGemini(model, contents) {
  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    CONFIG.TIMEOUT
  );

  try {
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

        signal: controller.signal,

        body: JSON.stringify({
          contents: contents,

          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1200
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error?.message ||
        "Gemini API request failed."
      );
    }

    const answer = data.candidates?.[0]
      ?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      throw new Error(
        "Gemini returned an empty response."
      );
    }

    activeModel = model;

    return answer;

  } finally {
    clearTimeout(timeout);
  }
}

/* ========== 10. MODEL FALLBACK ========== */

async function callGeminiRaw(promptText) {
  if (!API_KEY) {
    throw new Error("Gemini API key is missing.");
  }

  let lastError;

  for (const model of CONFIG.MODELS) {
    try {
      return await fetchGemini(model, [
        {
          role: "user",
          parts: [{ text: promptText }]
        }
      ]);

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

/* ========== 11. GEMINI CHAT BRAIN ========== */

async function callGemini(promptText, image = null) {
  if (!API_KEY) {
    throw new Error("Gemini API key is missing.");
  }

  const contents = MEMORY.slice(-CONFIG.MEMORY_LIMIT)
    .map(m => ({
      role: m.role,
      parts: [{ text: m.text }]
    }));

  const userParts = [];

  userParts.push({
    text:
      "You are J.A.R.V.I.S, a helpful personal AI assistant. " +
      "Call the user Boss when appropriate. " +
      "Answer clearly in English or Telugu according to the user's language. " +
      "Never claim an action was completed unless it actually happened.\n\n" +
      (promptText || "Analyze this image.")
  });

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

  let answer = await callGeminiWithContents(contents);

  remember("user", promptText || "Analyze this image.");
  remember("model", answer);

  return answer;
}

async function callGeminiWithContents(contents) {
  let lastError;

  for (const model of CONFIG.MODELS) {
    try {
      return await fetchGemini(model, contents);

    } catch (error) {
      lastError = error;

      console.warn(
        "Trying next model:",
        model,
        error.message
      );
    }
  }

  throw new Error(
    "Gemini connection failed: " +
    (lastError?.message || "Unknown error")
  );
}

/* ========== 12. TIME TOOL ========== */

function getTime() {
  return (
    "Current time: " +
    new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    })
  );
}

/* ========== 13. DATE TOOL ========== */

function getDate() {
  return (
    "Today's date: " +
    new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    })
  );
}

/* ========== 14. WEATHER TOOL ========== */

async function getWeather() {
  if (!navigator.geolocation) {
    throw new Error("Location is not supported.");
  }

  const position = await new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      reject,
      {
        timeout: 12000,
        enableHighAccuracy: false
      }
    );
  });

  const lat = position.coords.latitude;
  const lon = position.coords.longitude;

  const url =
    "https://api.open-meteo.com/v1/forecast" +
    "?latitude=" + lat +
    "&longitude=" + lon +
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m" +
    "&timezone=auto";

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Weather service unavailable.");
  }

  const data = await response.json();
  const w = data.current;

  const descriptions = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Fog",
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
    81: "Rain showers",
    82: "Heavy showers",
    95: "Thunderstorm",
    96: "Thunderstorm",
    99: "Thunderstorm"
  };

  return (
    "Weather: " +
    (descriptions[w.weather_code] || "Unknown") +
    ". Temperature: " + w.temperature_2m + "°C." +
    " Feels like: " + w.apparent_temperature + "°C." +
    " Humidity: " + w.relative_humidity_2m + "%." +
    " Wind: " + w.wind_speed_10m + " km/h."
  );
}

/* ========== 15. NEWS TOOL ========== */

function getNews() {
  const url =
    "https://news.google.com/search?q=" +
    encodeURIComponent("latest news") +
    "&hl=en-IN&gl=IN&ceid=IN:en";

  window.open(
    url,
    "_blank",
    "noopener,noreferrer"
  );

  return "Opening the latest news on Google News, Boss.";
}

/* ========== 16. CRYPTO TOOL ========== */

async function getCrypto() {
  const response = await fetch(
    "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd,inr"
  );

  if (!response.ok) {
    throw new Error("Crypto price service unavailable.");
  }

  const data = await response.json();

  return (
    "Crypto prices:\n" +
    "Bitcoin: $" + data.bitcoin.usd +
    " / ₹" + data.bitcoin.inr + "\n" +
    "Ethereum: $" + data.ethereum.usd +
    " / ₹" + data.ethereum.inr
  );
}

/* ========== 17. ALARM TOOL ========== */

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

  const now = new Date();
  const target = new Date();

  target.setHours(hours, minutes, 0, 0);

  if (target <= now) {
    target.setDate(target.getDate() + 1);
  }

  if (alarmTimer) {
    clearTimeout(alarmTimer);
  }

  const delay = target.getTime() - now.getTime();

  alarmTimer = setTimeout(() => {
    add("ALARM! Your scheduled time has arrived.", "ai");
    speak("Boss, your scheduled alarm has arrived.");
    alert("JARVIS ALARM!");

    alarmTimer = null;
  }, delay);

  return (
    "Alarm scheduled for " +
    target.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    }) +
    ". Keep the Jarvis page active."
  );
}

/* ========== 18. WEBSITE TOOLS ========== */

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

/* ========== 19. SEARCH TOOLS ========== */

function handleTools(text) {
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

  if (
    /^(?:please\s+)?(?:open\s+youtube|youtube\s+open|youtube)(?:\s+please)?[.!?]*$/i.test(text)
  ) {
    return openWebsite("https://youtube.com", "YouTube");
  }

  if (
    /^(?:please\s+)?(?:open\s+google|google\s+open|google)(?:\s+please)?[.!?]*$/i.test(text)
  ) {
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

  const urlCommand = text.match(
    /^\s*(?:open|visit|go to)\s+(https?:\/\/\S+)\s*$/i
  );

  if (urlCommand) {
    try {
      const destination = new URL(urlCommand[1]);

      if (
        destination.protocol !== "https:" &&
        destination.protocol !== "http:"
      ) {
        return "Only HTTP and HTTPS links can be opened.";
      }

      return openWebsite(
        destination.href,
        destination.hostname
      );

    } catch (error) {
      return "That link does not look valid.";
    }
  }

  const googleSearch = text.match(
    /^\s*(?:google\s+search|search\s+(?:on\s+)?google)(?:\s+for)?\s+(.+?)\s*$/i
  );

  if (googleSearch) {
    const query = googleSearch[1].trim();

    return openWebsite(
      "https://www.google.com/search?q=" +
      encodeURIComponent(query),
      "Google search"
    );
  }

  const playMatch = text.match(
    /^\s*play\s+(.+?)\s*$/i
  );

  const youtubeMatch = text.match(
    /^\s*youtube(?:\s+search)?(?:\s+for)?\s+(.+?)\s*$/i
  );

  const searchYoutubeMatch = text.match(
    /^\s*search\s+(?:on\s+)?youtube(?:\s+for)?\s+(.+?)\s*$/i
  );

  const videoQuery = (
    playMatch ||
    youtubeMatch ||
    searchYoutubeMatch
  )?.[1]?.trim();

  if (videoQuery) {
    return openWebsite(
      "https://www.youtube.com/results?search_query=" +
      encodeURIComponent(videoQuery),
      "YouTube search"
    );
  }

  const searchMatch = text.match(
    /^\s*(?:search|look up)\s+(?:for\s+)?(.+?)\s*$/i
  );

  if (searchMatch) {
    const query = searchMatch[1].trim();

    return openWebsite(
      "https://www.google.com/search?q=" +
      encodeURIComponent(query),
      "Google search"
    );
  }

  return null;
}

/* ========== 20. AGENT TOOL SYSTEM ========== */

const AGENT_TOOLS = Object.freeze({
  time: async () => getTime(),
  weather: async () => getWeather(),
  news: async () => getNews(),
  crypto: async () => getCrypto()
});

const AGENT_TOOL_NAMES = Object.freeze({
  time: "Time",
  weather: "Weather",
  news: "News",
  crypto: "Crypto"
});

/* ========== 21. AGENT REQUEST DETECTION ========== */

function isAgentModeRequest(text = "") {
  const value = String(text || "");

  if (
    /\b(?:agent(?:\s+mode)?|run\s+(?:the\s+)?agent|use\s+(?:the\s+)?agent)\b/i.test(value)
  ) {
    return true;
  }

  if (
    /\b(?:briefing|research|analy[sz]e|analysis)\b/i.test(value)
  ) {
    return true;
  }

  return (
    /\bplan\b/i.test(value) &&
    /\b(?:time|weather|news|crypto|bitcoin|btc)\b/i.test(value)
  );
}

/* ========== 22. AGENT TOOL PLANNER ========== */

function parseAgentToolPlan(responseText) {
  const text = String(responseText || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");

  if (start < 0 || end < start) {
    throw new Error("Agent plan format incorrect.");
  }

  const parsed = JSON.parse(
    text.slice(start, end + 1)
  );

  const allowed = new Set(
    Object.keys(AGENT_TOOLS)
  );

  return [
    ...new Set(
      parsed
        .filter(item => typeof item === "string")
        .map(item => item.trim().toLowerCase())
        .filter(item => allowed.has(item))
    )
  ];
}

function fallbackAgentToolPlan(goal) {
  const text = String(goal).toLowerCase();

  const selected = [];

  if (/\b(time|clock)\b/.test(text)) {
    selected.push("time");
  }

  if (/\b(weather|temperature|forecast)\b/.test(text)) {
    selected.push("weather");
  }

  if (/\b(news|headlines)\b/.test(text)) {
    selected.push("news");
  }

  if (/\b(crypto|bitcoin|btc|ethereum)\b/.test(text)) {
    selected.push("crypto");
  }

  return selected;
}

/* ========== 23. RUN AGENT ========== */

async function runAgent(goal) {
  add("Agent Mode activated.", "ai");

  add("Analyzing your goal...", "ai");

  const planPrompt =
    'Select the required tools from ["time","weather","news","crypto"]. ' +
    "Return ONLY a JSON array of tool names. " +
    "Do not invent other tools.\nGoal: " +
    JSON.stringify(String(goal));

  let toolsToRun = [];

  try {
    const plan = await callGeminiRaw(planPrompt);

    toolsToRun = parseAgentToolPlan(plan);

  } catch (error) {
    console.warn("Agent planner fallback:", error);

    toolsToRun = fallbackAgentToolPlan(goal);
  }

  if (!toolsToRun.length) {
    return await callGemini(
      "Help me with this goal: " + goal
    );
  }

  const results = {};

  for (let i = 0; i < toolsToRun.length; i++) {
    const tool = toolsToRun[i];

    add(
      "[" + (i + 1) + "/" + toolsToRun.length +
      "] Running " + AGENT_TOOL_NAMES[tool] + " tool...",
      "ai"
    );

    try {
      results[tool] = await AGENT_TOOLS[tool]();

    } catch (error) {
      results[tool] = "Tool error: " + error.message;
    }
  }

  add("Combining agent results...", "ai");

  const summaryPrompt =
    "User goal: " + JSON.stringify(String(goal)) +
    "\nTool results: " + JSON.stringify(results) +
    "\nGive a concise and useful English or Telugu summary. " +
    "Do not claim that an action succeeded if its result says otherwise.";

  return await callGemini(summaryPrompt);
}

/* ========== 24. MAIN AGENT ENGINE ========== */

async function processRequest(text, image = null) {
  if (agentMode && !image) {
    const directResult = handleTools(text);

    if (directResult !== null) {
      return directResult;
    }

    if (isAgentModeRequest(text)) {
      return await runAgent(text);
    }
  }

  return await callGemini(text, image);
}

/* ========== 25. MAIN MESSAGE SYSTEM ========== */

async function sendMessage(text, image = null) {
  text = String(text || "").trim();

  if ((!text && !image) || busy) return;

  if (!API_KEY) {
    add("API key missing. Open Settings.", "ai");
    return;
  }

  busy = true;

  if (sendBtn) sendBtn.disabled = true;

  add(
    text || "Analyze this image.",
    "user"
  );

  const loading = add(
    "Processing request...",
    "ai"
  );

  updateStatus(aiStatus, "THINKING", true);

  try {
    const answer = await processRequest(text, image);

    if (loading) {
      loading.textContent = "J.A.R.V.I.S: " + answer;
    }

    speak(answer);

    updateStatus(aiStatus, "READY", true);

  } catch (error) {
    console.error("JARVIS ERROR:", error);

    if (loading) {
      loading.textContent =
        "J.A.R.V.I.S ERROR: " +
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

    const text = input.value.trim();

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

    agentBtn.classList.toggle(
      "active",
      agentMode
    );

    updateStatus(
      agentStatus,
      agentMode ? "ACTIVE" : "DISABLED",
      agentMode
    );

    add(
      agentMode
        ? "Agent Mode activated."
        : "Agent Mode disabled. Normal AI chat is active.",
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

    updateStatus(
      voiceStatus,
      "LISTENING",
      true
    );
  };

  recognition.onresult = event => {
    const spokenText =
      event.results[0][0].transcript;

    if (input) input.value = spokenText;

    sendMessage(spokenText);
  };
   recognition.onresult = event => {
    const spokenText =
      event.results[0][0].transcript;

    if (input) input.value = spokenText;

    sendMessage(spokenText);
  };

  recognition.onerror = event => {
    add(
      "Voice error: " + event.error,
      "ai"
    );

    updateStatus(
      voiceStatus,
      "ERROR",
      false
    );
  };

  recognition.onend = () => {
    micBtn.textContent = "🎙 VOICE";

    updateStatus(
      voiceStatus,
      "READY",
      true
    );
  };
   
  micBtn.addEventListener("click", () => {
    try {
      recognition.start();

    } catch (error) {
      console.warn("Voice already running.");
    }
  });

} else {
  if (micBtn) micBtn.disabled = true;

  updateStatus(
    voiceStatus,
    "UNSUPPORTED",
    false
  );
}

/* ========== 29. CAMERA SYSTEM ========== */

if (camBtn && imgInput) {
  camBtn.addEventListener("click", () => {
    imgInput.click();
  });

  imgInput.addEventListener("change", async () => {
    const file = imgInput.files[0];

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
          resolve(
            reader.result.split(",")[1]
          );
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
      add(
        "Camera error: " + error.message,
        "ai"
      );

    } finally {
      imgInput.value = "";
    }
  });
}

/* ========== 30. CLEAR CHAT ========== */

if (clearBtn) {
  clearBtn.addEventListener("click", () => {
    if (!confirm("Clear all Jarvis chat history?")) {
      return;
    }

    MEMORY = [];

    localStorage.removeItem(MEMORY_KEY);

    if (chat) chat.innerHTML = "";
     updateStatus(memoryStatus, "ACTIVE", true);

    add(
      "Chat cleared. All systems ready.",
      "ai"
    );
  });
}

/* ========== 31. SETTINGS ========== */

if (settingsBtn) {
  settingsBtn.addEventListener("click", () => {
    const key = prompt(
      "J.A.R.V.I.S SETTINGS\n\nEnter your Gemini API Key:",
      API_KEY
    );

    if (key && key.trim()) {
      API_KEY = key.trim();

      activeModel = "";

      updateStatus(aiStatus, "READY", true);

      add(
        "API key updated for this session.",
        "ai"
      );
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

/* ========== 34. INITIALIZE JARVIS ========== */

function initializeJarvis() {
  loadMemory();

  updateStatus(
    agentStatus,
    "ACTIVE",
    true
  );

  if (!MEMORY.length) {
    add(
      "Initializing systems... Welcome back, Boss.",
      "ai"
    );
  }
   requestAPIKey();
}

initializeJarvis();

/* ==========================================
   END OF J.A.R.V.I.S SCRIPT
========================================== */
