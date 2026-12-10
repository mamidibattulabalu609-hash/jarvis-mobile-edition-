"use strict";

/* ==========================================
   JARVIS MOBILE AI ASSISTANT
   GEMINI AI + AGENT MODE
   VOICE + CAMERA + MEMORY + COMMANDS
========================================== */

const CONFIG = {
  MODEL: "gemini-3.5-flash",
  API_URL: "https://generativelanguage.googleapis.com/v1beta/models/",
  MAX_HISTORY: 12,
  TIMEOUT: 45000
};

/* ==========================================
   HTML ELEMENTS
========================================== */

const $ = id => document.getElementById(id);

const chat = $("chat");
const input = $("msg");
const form = $("chat-form");
const sendBtn = $("send");

const aiStatus = $("ai-status");
const networkStatus = $("network-status");
const voiceStatus = $("voice-status");
const memoryStatus = $("memory-status");
const agentStatus = $("agent-status");

const micBtn = $("mic-btn");
const camBtn = $("cam-btn");
const clearBtn = $("clear-btn");
const settingsBtn = $("settings-btn");
const agentBtn = $("agent-btn");
const imgInput = $("img-input");

/* ==========================================
   VARIABLES
========================================== */

let apiKey = "";
let agentMode = true;
let busy = false;
let recognition = null;
let alarmTimer = null;

let history = [];

const MEMORY_KEY = "jarvis_chat_history";

/* ==========================================
   API KEY SYSTEM
   KEY IS NEVER SAVED TO LOCAL STORAGE
========================================== */

function requestAPIKey() {
  const key = prompt(
    "JARVIS SECURITY SYSTEM\n\nEnter your Gemini API Key:"
  );

  if (key && key.trim()) {
    apiKey = key.trim();

    updateStatus(aiStatus, "READY", true);

    addMessage(
      "API key received. Gemini AI engine is ready. How may I assist you?",
      "ai"
    );
  } else {
    apiKey = "";

    updateStatus(aiStatus, "WAITING", false);

    addMessage(
      "API key missing. Open Settings to connect Gemini AI.",
      "ai"
    );
  }
}

/* ==========================================
   STATUS SYSTEM
========================================== */

function updateStatus(element, message, success) {
  if (!element) return;

  element.textContent = "● " + message;
  element.className = success ? "ready" : "waiting";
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

/* ==========================================
   CHAT DISPLAY
========================================== */

function addMessage(text, type = "ai") {
  const message = document.createElement("div");

  message.className = "message " + type;

  message.textContent =
    (type === "user" ? "YOU: " : "JARVIS: ") + text;

  chat.appendChild(message);

  chat.scrollTop = chat.scrollHeight;

  return message;
}

/* ==========================================
   MEMORY SYSTEM
========================================== */

function loadMemory() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(MEMORY_KEY) || "[]"
    );

    history = Array.isArray(saved) ? saved : [];

    history = history.filter(item =>
      item &&
      ["user", "model"].includes(item.role) &&
      Array.isArray(item.parts) &&
      item.parts.some(part =>
        typeof part.text === "string"
      )
    ).slice(-CONFIG.MAX_HISTORY);

    history.forEach(item => {
      const text = item.parts
        .map(part => part.text || "")
        .join("");

      addMessage(
        text,
        item.role === "user" ? "user" : "ai"
      );
    });

    updateStatus(memoryStatus, "ACTIVE", true);

  } catch (error) {
    history = [];
    updateStatus(memoryStatus, "ERROR", false);
  }
}

function saveMemory() {
  history = history.slice(-CONFIG.MAX_HISTORY);

  try {
    localStorage.setItem(
      MEMORY_KEY,
      JSON.stringify(history)
    );

    updateStatus(memoryStatus, "ACTIVE", true);

  } catch (error) {
    updateStatus(memoryStatus, "ERROR", false);
    console.error(error);
  }
}

/* ==========================================
   VOICE OUTPUT
========================================== */

function speak(text) {
  if (!("speechSynthesis" in window)) {
    return;
  }

  window.speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(text);

  speech.lang = "en-IN";
  speech.rate = 1;
  speech.pitch = 1;
  speech.volume = 1;

  window.speechSynthesis.speak(speech);
}

/* ==========================================
   GEMINI AI CONNECTION
========================================== */

async function askGemini(message, image = null) {
  if (!apiKey) {
    throw new Error("API key missing. Open Settings.");
  }

  const parts = [
    {
      text:
        "You are JARVIS, a helpful personal AI assistant. " +
        "Respond in clear, simple English. " +
        "You can explain tasks, answer questions and suggest actions. " +
        "Never claim to have performed an action unless it was actually performed.\n\n" +
        message
    }
  ];

  if (image) {
    parts.push({
      inline_data: {
        mime_type: image.mime_type,
        data: image.data
      }
    });
  }

  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    CONFIG.TIMEOUT
  );

  try {
    const response = await fetch(
      CONFIG.API_URL +
      CONFIG.MODEL +
      ":generateContent?key=" +
      encodeURIComponent(apiKey),
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        signal: controller.signal,

        body: JSON.stringify({
          contents: [
            ...history,
            {
              role: "user",
              parts: parts
            }
          ],

          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1024
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error?.message || "Gemini connection failed."
      );
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      throw new Error("Gemini returned an empty response.");
    }

    history.push(
      {
        role: "user",
        parts: [{ text: message || "Analyze this image." }]
      },
      {
        role: "model",
        parts: [{ text: answer }]
      }
    );

    saveMemory();

    return answer;

  } finally {
    clearTimeout(timeout);
  }
}

/* ==========================================
   TIME SYSTEM
========================================== */

function tellTime() {
  const time = new Date().toLocaleTimeString(
    "en-IN",
    {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    }
  );

  return "The current time is " + time;
}

/* ==========================================
   DATE SYSTEM
========================================== */

function tellDate() {
  const date = new Date().toLocaleDateString(
    "en-IN",
    {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }
  );

  return "Today is " + date;
}

/* ==========================================
   WEATHER SYSTEM
========================================== */

async function getWeather() {
  if (!navigator.geolocation) {
    throw new Error("Location is not supported.");
  }

  const position = await new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      reject,
      {
        enableHighAccuracy: false,
        timeout: 12000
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
  const weather = data.current;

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
    82: "Heavy rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm",
    99: "Thunderstorm"
  };

  const description =
    descriptions[weather.weather_code] || "Unknown conditions";

  return (
    "Current weather: " + description +
    ". Temperature: " + weather.temperature_2m + "°C." +
    " Feels like: " + weather.apparent_temperature + "°C." +
    " Humidity: " + weather.relative_humidity_2m + "%." +
    " Wind speed: " + weather.wind_speed_10m + " km/h."
  );
}

/* ==========================================
   ALARM SYSTEM
========================================== */

function setAlarm(command) {
  const match = command.match(
    /(?:set|create)\s+(?:an?\s+)?alarm\s+(?:for|at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i
  );

  if (!match) {
    return "Please say: Set alarm for 7:30 AM.";
  }

  let hours = Number(match[1]);
  const minutes = Number(match[2] || 0);
  const period = (match[3] || "").toLowerCase();

  if (
    minutes > 59 ||
    hours < 1 ||
    hours > (period ? 12 : 23)
  ) {
    return "Please enter a valid alarm time.";
  }

  if (period === "pm" && hours < 12) {
    hours += 12;
  }

  if (period === "am" && hours === 12) {
    hours = 0;
  }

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
    addMessage("ALARM! Your scheduled time has arrived.", "ai");
    speak("Attention. Your alarm is ringing.");
    alert("JARVIS ALARM: Your scheduled time has arrived.");
    alarmTimer = null;
  }, delay);

  return (
    "Alarm successfully scheduled for " +
    target.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    }) +
    ". Keep Jarvis open for the alarm."
  );
}

/* ==========================================
   OPEN APPS AND WEBSITES
========================================== */

function openWebsite(url, name) {
  const opened = window.open(url, "_blank");

  if (opened) {
    return name + " opened successfully.";
  }

  return "Browser blocked the new tab. Please allow pop-ups.";
}

function openApp(command) {
  const apps = [
    {
      names: ["youtube music", "music"],
      url: "https://music.youtube.com/",
      title: "YouTube Music"
    },
    {
      names: ["youtube"],
      url: "https://www.youtube.com/",
      title: "YouTube"
    },
    {
      names: ["google maps", "maps"],
      url: "https://maps.google.com/",
      title: "Google Maps"
    },
    {
      names: ["gmail"],
      url: "https://mail.google.com/",
      title: "Gmail"
    },
    {
      names: ["whatsapp"],
      url: "https://wa.me/",
      title: "WhatsApp"
    },
    {
      names: ["google"],
      url: "https://www.google.com/",
      title: "Google"
    }
  ];

  const match = command.match(
    /^(?:please\s+)?(?:open|launch|start)\s+(.+?)\s*$/
  );

  if (!match) return null;

  const requested = match[1].toLowerCase();

  const app = apps.find(item =>
    item.names.includes(requested)
  );

  if (!app) return null;

  return openWebsite(app.url, app.title);
}

/* ==========================================
   AGENT MODE
========================================== */

async function executeAgentCommand(text) {
  const command = text.toLowerCase().trim();

  // TIME
  if (
    /\b(what time|current time|tell me the time|time now)\b/.test(command)
  ) {
    return tellTime();
  }

  // DATE
  if (
    /\b(today's date|today date|what is the date|current date)\b/.test(command)
  ) {
    return tellDate();
  }

  // WEATHER
  if (
    /\b(weather|temperature|forecast)\b/.test(command)
  ) {
    return await getWeather();
  }

  // ALARM
  if (/\b(alarm|remind me)\b/.test(command)) {
    return setAlarm(text);
  }

  // OPEN APPS
  const appResult = openApp(command);

  if (appResult) {
    return appResult;
  }

  // PLAY MUSIC
  if (
    /\b(play music|play a song|open music)\b/.test(command)
  ) {
    return openWebsite(
      "https://music.youtube.com/",
      "YouTube Music"
    );
  }

  // GOOGLE SEARCH
  const searchMatch = command.match(
    /^(?:search google for|google search for)\s+(.+)$/
  );

  if (searchMatch) {
    return openWebsite(
      "https://www.google.com/search?q=" +
      encodeURIComponent(searchMatch[1]),
      "Google search"
    );
  }

  return null;
}

/* ==========================================
   MAIN MESSAGE SYSTEM
========================================== */

async function sendMessage(text, image = null) {
  text = text.trim();

  if ((!text && !image) || busy) return;

  if (!apiKey) {
    addMessage(
      "Gemini API key missing. Open Settings to connect.",
      "ai"
    );
    return;
  }

  busy = true;
  sendBtn.disabled = true;

  addMessage(
    text || "Analyze this image.",
    "user"
  );

  const loading = addMessage(
    "Initializing response...",
    "ai"
  );

  updateStatus(aiStatus, "THINKING", true);

  try {
    let answer = null;

    // AGENT COMMANDS
    if (agentMode && !image) {
      try {
        answer = await executeAgentCommand(text);
      } catch (error) {
        answer = "Agent error: " + error.message;
      }
    }

    // GEMINI AI
    if (answer === null) {
      answer = await askGemini(text, image);
    }

    loading.textContent = "JARVIS: " + answer;

    speak(answer);

    updateStatus(aiStatus, "READY", true);

  } catch (error) {
    console.error("JARVIS ERROR:", error);

    loading.textContent =
      "JARVIS ERROR: " +
      (error.name === "AbortError"
        ? "Request timed out. Please try again."
        : error.message);

    updateStatus(aiStatus, "ERROR", false);

  } finally {
    busy = false;
    sendBtn.disabled = false;
    input.focus();
  }
}

/* ==========================================
   SEND BUTTON
========================================== */

form.addEventListener("submit", event => {
  event.preventDefault();

  const text = input.value.trim();

  if (!text) return;

  input.value = "";

  sendMessage(text);
});

/* ==========================================
   AGENT MODE BUTTON
========================================== */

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

    addMessage(
      agentMode
        ? "Agent Mode activated. Commands are ready."
        : "Agent Mode disabled. Normal AI chat is active.",
      "ai"
    );
  });
}

/* ==========================================
   VOICE INPUT
========================================== */

const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();

  recognition.lang = "en-IN";
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onstart = () => {
    micBtn.textContent = "🔴 LISTENING";
    updateStatus(voiceStatus, "LISTENING", true);
  };

  recognition.onresult = event => {
    const spokenText =
      event.results[0][0].transcript;

    input.value = spokenText;

    sendMessage(spokenText);
  };

  recognition.onerror = event => {
    addMessage(
      "Voice error: " + event.error,
      "ai"
    );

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
      console.log("Recognition already running.");
    }
  });

} else {
  micBtn.disabled = true;

  updateStatus(
    voiceStatus,
    "UNSUPPORTED",
    false
  );
}

/* ==========================================
   CAMERA SYSTEM
========================================== */

camBtn.addEventListener("click", () => {
  imgInput.click();
});

imgInput.addEventListener("change", async () => {
  const file = imgInput.files[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    addMessage("Please select a valid image.", "ai");
    imgInput.value = "";
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    addMessage(
      "Please select an image smaller than 5 MB.",
      "ai"
    );

    imgInput.value = "";
    return;
  }

  try {
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        resolve(reader.result.split(",")[1]);
      };

      reader.onerror = () => {
        reject(new Error("Unable to read image."));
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
    addMessage(
      "Camera error: " + error.message,
      "ai"
    );

  } finally {
    imgInput.value = "";
  }
});

/* ==========================================
   CLEAR CHAT
========================================== */

clearBtn.addEventListener("click", () => {
  if (!confirm("Do you want to clear chat history?")) {
    return;
  }

  history = [];

  chat.innerHTML = "";

  saveMemory();

  addMessage(
    "Chat cleared. JARVIS systems ready.",
    "ai"
  );
});

/* ==========================================
   SETTINGS
========================================== */

settingsBtn.addEventListener("click", () => {
  const key = prompt(
    "JARVIS SETTINGS\n\nEnter your Gemini API Key:",
    apiKey
  );

  if (key && key.trim()) {
    apiKey = key.trim();

    updateStatus(aiStatus, "READY", true);

    addMessage(
      "Gemini API key updated for this session.",
      "ai"
    );
  }
});

/* ==========================================
   QUICK COMMAND BUTTONS
========================================== */

document.querySelectorAll("[data-command]").forEach(button => {
  button.addEventListener("click", () => {
    const command = button.dataset.command;

    sendMessage(command);
  });
});

/* ==========================================
   INITIALIZE JARVIS
========================================== */

function initializeJarvis() {
  checkNetwork();

  loadMemory();

  updateStatus(
    voiceStatus,
    SpeechRecognition ? "READY" : "UNSUPPORTED",
    !!SpeechRecognition
  );

  updateStatus(agentStatus, "ACTIVE", true);

  if (!history.length) {
    addMessage(
      "JARVIS: Initializing systems...",
      "ai"
    );
  }

  requestAPIKey();
}

initializeJarvis();
