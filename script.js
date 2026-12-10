
/* =====================================================
   J.A.R.V.I.S - PERSONAL AI ASSISTANT
   Gemini 3.5 Flash-Lite
   CHAT + MEMORY + VOICE + VISION
   WEATHER + TIME + ALARM
   APP LAUNCHER + MUSIC
===================================================== */

"use strict";

// =====================================================
// 1. CONFIGURATION
// =====================================================

const CONFIG = {
    MODEL: "gemini-3.5-flash-lite",

    API_URL:
        "https://generativelanguage.googleapis.com/v1beta/models/",

    HISTORY_KEY: "jarvis_chat_history",

    MAX_HISTORY: 12,

    MAX_IMAGE_SIZE: 5 * 1024 * 1024,

    TIMEOUT: 45000
};

// =====================================================
// 2. HTML ELEMENTS
// =====================================================

const $ = id => document.getElementById(id);

const chat = $("chat");
const input = $("msg");
const sendBtn = $("send");

const micBtn = $("mic-btn");
const camBtn = $("cam-btn");
const imgInput = $("img-input");

const clearBtn = $("clear-btn");
const settingsBtn = $("settings-btn");

const apiDialog = $("api-dialog");
const apiKeyInput = $("api-key");
const saveKeyBtn = $("save-key");
const closeSettingsBtn = $("close-settings");
const keyStatus = $("key-status");

const autoVoice = $("auto-voice");
const stopVoiceBtn = $("stop-voice");

const coreStatus = $("core-status");
const systemLabel = $("system-label");

const aiStatus = $("ai-status");
const networkStatus = $("network-status");
const voiceStatus = $("voice-status");

// =====================================================
// 3. APPLICATION VARIABLES
// =====================================================

let apiKey = "";

let conversation = [];

let selectedImage = null;

let isProcessing = false;

let recognition = null;

let isListening = false;

let jarvisAlarm = null;

let alarmTime = null;

// =====================================================
// 4. SYSTEM STATUS
// =====================================================

function setStatus(element, message, success = true) {

    if (!element) return;

    element.textContent = "● " + message;

    element.className = success ? "on" : "off";
}

function updateSystem(state = "idle") {

    const states = {

        idle: ["CORE ACTIVE", "● SYSTEM ONLINE"],

        listening: ["LISTENING...", "● VOICE ACTIVE"],

        thinking: ["PROCESSING...", "● AI THINKING"],

        error: ["SYSTEM ERROR", "● CHECK CONNECTION"]

    };

    const current = states[state] || states.idle;

    if (coreStatus) {
        coreStatus.textContent = current[0];
    }

    if (systemLabel) {
        systemLabel.textContent = current[1];
    }
}

// =====================================================
// 5. CHAT DISPLAY
// =====================================================

function addMessage(text, type = "ai") {

    if (!chat) return null;

    const message = document.createElement("div");

    message.className = "msg " + type;

    message.textContent = text;

    chat.appendChild(message);

    chat.scrollTop = chat.scrollHeight;

    return message;
}

function jarvisMessage(text) {

    return addMessage("JARVIS: " + text, "ai");
}

function userMessage(text) {

    return addMessage("YOU: " + text, "user");
}

function errorMessage(text) {

    const message = jarvisMessage("ERROR: " + text);

    if (message) {
        message.classList.add("error");
    }
}

// =====================================================
// 6. VOICE OUTPUT
// =====================================================

function speak(text) {

    if (!("speechSynthesis" in window)) {

        setStatus(voiceStatus, "NOT SUPPORTED", false);

        return;
    }

    window.speechSynthesis.cancel();

    const speech = new SpeechSynthesisUtterance(text);

    speech.lang = "en-IN";

    speech.rate = 1;

    speech.pitch = 1;

    speech.volume = 1;

    speech.onstart = () => {

        setStatus(voiceStatus, "SPEAKING", true);

    };

    speech.onend = () => {

        setStatus(voiceStatus, "READY", true);

    };

    speech.onerror = event => {

        console.warn("Speech error:", event.error);

        setStatus(voiceStatus, "VOICE ERROR", false);

    };

    window.speechSynthesis.speak(speech);
}

function localReply(text) {

    jarvisMessage(text);

    speak(text);
}

function stopVoice() {

    if ("speechSynthesis" in window) {

        window.speechSynthesis.cancel();

    }

    if (recognition && isListening) {

        recognition.stop();

    }

    setStatus(voiceStatus, "READY", true);
}

// =====================================================
// 7. CHAT MEMORY
// =====================================================

function loadMemory() {

    try {

        const saved = localStorage.getItem(
            CONFIG.HISTORY_KEY
        );

        const data = JSON.parse(saved || "[]");

        if (!Array.isArray(data)) {

            conversation = [];

            return;
        }

        conversation = data
            .filter(item =>
                item &&
                ["user", "model"].includes(item.role) &&
                typeof item.text === "string"
            )
            .slice(-CONFIG.MAX_HISTORY);

    } catch (error) {

        console.warn("Memory error:", error);

        conversation = [];
    }
}

function saveMemory() {

    try {

        conversation = conversation.slice(
            -CONFIG.MAX_HISTORY
        );

        localStorage.setItem(
            CONFIG.HISTORY_KEY,
            JSON.stringify(conversation)
        );

    } catch (error) {

        console.warn("Memory storage error:", error);
    }
}

function restoreChat() {

    if (!chat) return;

    chat.innerHTML = "";

    conversation.forEach(item => {

        if (item.role === "user") {

            userMessage(item.text);

        } else {

            jarvisMessage(item.text);

        }

    });

    chat.scrollTop = chat.scrollHeight;
}

// =====================================================
// 8. API KEY SETTINGS
// =====================================================

function openSettings() {

    if (apiDialog && typeof apiDialog.showModal === "function") {

        if (!apiDialog.open) {
            apiDialog.showModal();
        }

        apiKeyInput?.focus();

    } else {

        const enteredKey = prompt(
            "Enter your Gemini API key:"
        );

        if (enteredKey) {
            setAPIKey(enteredKey);
        }
    }
}

function setAPIKey(key) {

    const value = key.trim();

    if (!value) {

        if (keyStatus) {
            keyStatus.textContent = "Enter a valid API key.";
        }

        return;
    }

    apiKey = value;

    if (keyStatus) {
        keyStatus.textContent = "API key entered.";
    }

    if (apiKeyInput) {
        apiKeyInput.value = "";
    }

    if (apiDialog?.open) {
        apiDialog.close();
    }

    setStatus(aiStatus, "READY", true);

    jarvisMessage("API key received. Systems ready.");
}

function saveAPIKey() {

    if (!apiKeyInput) return;

    setAPIKey(apiKeyInput.value);
}

function closeSettings() {

    apiDialog?.close();
}

function clearAPIKey() {

    apiKey = "";

    setStatus(aiStatus, "WAITING FOR KEY", false);

    openSettings();
}

// =====================================================
// 9. GEMINI AI CONNECTION
// =====================================================

async function askGemini(userText, image = null) {

    if (!apiKey) {

        throw new Error("Gemini API key is missing.");

    }

    const endpoint =
        CONFIG.API_URL +
        CONFIG.MODEL +
        ":generateContent";

    const parts = [];

    if (image) {

        parts.push({

            inline_data: {

                mime_type: image.type,

                data: image.data

            }

        });

    }

    parts.push({

        text: userText

    });

    const history = conversation
        .slice(-CONFIG.MAX_HISTORY)
        .map(item => ({

            role: item.role,

            parts: [{

                text: item.text

            }]

        }));

    const controller = new AbortController();

    const timeout = setTimeout(
        () => controller.abort(),
        CONFIG.TIMEOUT
    );

    try {

        const response = await fetch(endpoint, {

            method: "POST",

            headers: {

                "Content-Type": "application/json",

                "x-goog-api-key": apiKey

            },

            signal: controller.signal,

            body: JSON.stringify({

                system_instruction: {

                    parts: [{

                        text:
                            "You are JARVIS, a helpful personal AI assistant. " +
                            "Your name is JARVIS, never KALKI. " +
                            "Give accurate, friendly and concise answers. " +
                            "Use simple English when appropriate. " +
                            "Help with education, programming, technology and general questions. " +
                            "Never pretend to control a device or perform an action that you cannot perform."

                    }]

                },

                contents: [

                    ...history,

                    {

                        role: "user",

                        parts: parts

                    }

                ],

                generationConfig: {

                    maxOutputTokens: 1024,

                    temperature: 0.7

                }

            })

        });

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data?.error?.message ||
                "Gemini connection failed."
            );

        }

        const answer = data?.candidates?.[0]?.content?.parts
            ?.map(part => part.text || "")
            .join("")
            .trim();

        if (!answer) {

            throw new Error("JARVIS received an empty response.");

        }

        return answer;

    } catch (error) {

        if (error.name === "AbortError") {

            throw new Error("Request timed out. Try again.");

        }

        throw error;

    } finally {

        clearTimeout(timeout);

    }
}

// =====================================================
// 10. IMAGE CONVERSION
// =====================================================

function convertImage(file) {

    return new Promise((resolve, reject) => {

        const supportedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!file || !supportedTypes.includes(file.type)) {

            reject(new Error(
                "Choose a JPG, PNG or WebP image."
            ));

            return;
        }

        if (file.size > CONFIG.MAX_IMAGE_SIZE) {

            reject(new Error(
                "Image must be smaller than 5 MB."
            ));

            return;
        }

        const reader = new FileReader();

        reader.onload = () => {

            try {

                const result = reader.result;

                const base64 = result.split(",")[1];

                if (!base64) {

                    throw new Error("Image conversion failed.");

                }

                resolve({

                    type: file.type,

                    data: base64

                });

            } catch (error) {

                reject(error);

            }

        };

        reader.onerror = () => {

            reject(new Error("Unable to read image."));

        };

        reader.readAsDataURL(file);

    });
}

// =====================================================
// 11. CURRENT TIME AND DATE
// =====================================================

function tellTime() {

    const now = new Date();

    const time = now.toLocaleTimeString("en-IN", {

        hour: "2-digit",

        minute: "2-digit",

        hour12: true

    });

    const date = now.toLocaleDateString("en-IN", {

        weekday: "long",

        day: "numeric",

        month: "long",

        year: "numeric"

    });

    localReply(

        "The current time is " +
        time +
        ". Today is " +
        date

    );
}

// =====================================================
// 12. WEATHER REPORT
// =====================================================

async function tellWeather() {

    jarvisMessage("Checking your local weather...");

    if (!navigator.geolocation) {

        localReply("Location is not supported by your browser.");

        return;
    }

    navigator.geolocation.getCurrentPosition(

        async position => {

            try {

                const latitude = position.coords.latitude;

                const longitude = position.coords.longitude;

                const url =
                    "https://api.open-meteo.com/v1/forecast" +
                    "?latitude=" + latitude +
                    "&longitude=" + longitude +
                    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m" +
                    "&timezone=auto";

                const response = await fetch(url);

                if (!response.ok) {

                    throw new Error("Weather service unavailable.");

                }

                const data = await response.json();

                const weather = data.current;

                const conditions = {

                    0: "Clear sky",

                    1: "Mainly clear",

                    2: "Partly cloudy",

                    3: "Cloudy",

                    45: "Foggy",

                    48: "Foggy",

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

                    96: "Thunderstorm with hail",

                    99: "Heavy thunderstorm"

                };

                const description =
                    conditions[weather.weather_code] ||
                    "Weather information available";

                const report =

                    "Current weather report. " +

                    description + ". " +

                    "Temperature " +

                    Math.round(weather.temperature_2m) +

                    " degrees Celsius. " +

                    "Feels like " +

                    Math.round(weather.apparent_temperature) +

                    " degrees. " +

                    "Humidity " +

                    weather.relative_humidity_2m +

                    " percent. " +

                    "Wind speed " +

                    weather.wind_speed_10m +

                    " kilometers per hour.";

                localReply(report);

            } catch (error) {

                console.error(error);

                localReply(
                    "Sorry, I could not retrieve the weather."
                );

            }

        },

        error => {

            localReply(
                "Please allow location permission to check your local weather."
            );

        },

        {

            enableHighAccuracy: false,

            timeout: 15000,

            maximumAge: 300000

        }

    );
}

// =====================================================
// 13. ALARM SYSTEM
// =====================================================

function setJarvisAlarm(command) {

    let alarmDate = new Date();

    const minutesMatch = command.match(
        /\bin\s+(\d+)\s+minutes?\b/
    );

    const hoursMatch = command.match(
        /\bin\s+(\d+)\s+hours?\b/
    );

    if (minutesMatch || hoursMatch) {

        const minutes = minutesMatch
            ? Number(minutesMatch[1])
            : 0;

        const hours = hoursMatch
            ? Number(hoursMatch[1])
            : 0;

        if (
            !Number.isSafeInteger(minutes) ||
            !Number.isSafeInteger(hours) ||
            minutes < 0 ||
            hours < 0 ||
            minutes > 1440 ||
            hours > 24 ||
            hours * 60 + minutes === 0 ||
            hours * 60 + minutes > 1440
        ) {

            localReply("Please provide a valid alarm duration.");

            return;
        }

        alarmDate.setTime(
            Date.now() + (hours * 60 + minutes) * 60000
        );

    } else {

        const match = command.match(
            /\b(?:at|for)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i
        );

        if (!match) {

            localReply(
                "Please say set alarm for 6:30 AM."
            );

            return;
        }

        let hour = Number(match[1]);

        const minute = Number(match[2] || 0);

        const period = (match[3] || "").toLowerCase();

        if (
            minute > 59 ||
            hour > 23 ||
            hour < 0 ||
            (period && (hour < 1 || hour > 12))
        ) {

            localReply("That is not a valid alarm time.");

            return;
        }

        if (period === "pm" && hour !== 12) {
            hour += 12;
        }

        if (period === "am" && hour === 12) {
            hour = 0;
        }

        alarmDate.setHours(hour, minute, 0, 0);

        if (alarmDate.getTime() <= Date.now()) {
            alarmDate.setDate(alarmDate.getDate() + 1);
        }

    }

    if (jarvisAlarm !== null) {

        clearTimeout(jarvisAlarm);

    }

    alarmTime = alarmDate;

    const formattedTime = alarmDate.toLocaleTimeString(
        "en-IN",
        {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
        }
    );

    const delay = alarmDate.getTime() - Date.now();

    jarvisAlarm = setTimeout(() => {

        jarvisAlarm = null;

        alarmTime = null;

        localReply(
            "Attention! Your JARVIS alarm is ringing."
        );

        if (
            "Notification" in window &&
            Notification.permission === "granted"
        ) {

            new Notification("JARVIS ALARM", {

                body: "Your scheduled alarm is due."

            });

        }

    }, delay);

    localReply(
        "Your browser alarm has been set for " +
        formattedTime +
        ". Keep JARVIS open."
    );
}

function cancelJarvisAlarm() {

    if (jarvisAlarm === null) {

        localReply("There is no active JARVIS alarm.");

        return;
    }

    clearTimeout(jarvisAlarm);

    jarvisAlarm = null;

    alarmTime = null;

    localReply("Your alarm has been cancelled.");
}

// =====================================================
// 14. APP LAUNCHER
// =====================================================

function openJarvisApp(command) {

    const apps = [

        {
            names: ["youtube music"],
            url: "https://music.youtube.com/"
        },

        {
            names: ["google maps", "maps"],
            url: "https://maps.google.com/"
        },

        {
            names: ["youtube"],
            url: "https://www.youtube.com/"
        },

        {
            names: ["whatsapp"],
            url: "https://www.whatsapp.com/"
        },

        {
            names: ["gmail"],
            url: "https://mail.google.com/"
        },

        {
            names: ["spotify"],
            url: "https://open.spotify.com/"
        },

        {
            names: ["google"],
            url: "https://www.google.com/"
        }

    ];

    const match = command.match(
        /^(?:jarvis\s+)?open\s+(.+?)\s*[.!?]*$/
    );

    if (!match) return false;

    const requestedApp  = match[1].trim();

    const app = apps.find(item =>
        item.names.includes(requestedApp)
    );

    if (!app) return false;

    jarvisMessage("Opening " + app.names[0] + "...");

    const newTab = window.open(app.url, "_blank");

    if (!newTab) {

        jarvisMessage(
            "Browser blocked the new tab. Allow popups and try again."
        );

    }

    return true;
}

// =====================================================
// 15. MUSIC SYSTEM
// =====================================================
function playJarvisMusic(command) {

    let search = command

        .replace(/jarvis/gi, "")

        .replace(/please/gi, "")

        .replace(/play/gi, "")

        .replace(/listen to/gi, "")

        .replace(/some/gi, "")

        .replace(/music/gi, "")

        .replace(/songs?/gi, "")

        .replace(/on youtube music/gi, "")

        .trim();

    if (!search) {

        search = "Telugu popular songs";

    }

    const url =
        "https://music.youtube.com/search?q=" +
        encodeURIComponent(search);

    jarvisMessage("Searching music for " + search + ".");

    const newTab = window.open(url, "_blank");
   if (!newTab) {

        jarvisMessage(
            "Please allow popups in your browser."
        );

    }

    return true;
}

function stopJarvisMusic() {

    localReply(
        "Please stop playback in your music application. " +
        "I cannot directly control another app's music."
    );
}

// =====================================================
// 16. WEB SEARCH
// =====================================================

function searchJarvisWeb(command) {

    const match = command.match(
        /^(?:jarvis\s+)?search(?:\s+for)?\s+(.+)$/i
    );
   if (!match) return false;

    const query = match[1].trim();

    if (!query) return false;

    const url =
        "https://www.google.com/search?q=" +
        encodeURIComponent(query);

    jarvisMessage("Searching Google for " + query + ".");

    const newTab = window.open(url, "_blank");

    if (!newTab) {
        jarvisMessage("Please allow browser popups.");
    }

    return true;
}

// =====================================================
// 17. LOCAL COMMAND RECOGNITION
// =====================================================
async function handleLocalCommand(text) {

    const command = text.toLowerCase().trim();

    // TIME

    if (
        /\b(what time is it|current time|tell me the time|time now|what's the time)\b/.test(command)
    ) {

        tellTime();

        return true;
    }

    // DATE

    if (
        /\b(what is the date|today's date|what day is it|tell me the date)\b/.test(command)
    ) {

        const date = new Date().toLocaleDateString(
            "en-IN",
            {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
            }
        );

        localReply("Today is " + date + ".");
            return true;
    }

    // WEATHER

    if (
        /\b(weather|temperature|forecast|is it raining|how hot is it)\b/.test(command)
    ) {

        await tellWeather();

        return true;
    }

    // CANCEL ALARM

    if (
        /\b(cancel alarm|stop alarm|delete alarm|remove alarm)\b/.test(command)
    ) {

        cancelJarvisAlarm();

        return true;
    }

    // SET ALARM

    if (
        /\b(set|create)\b.*\balarm\b/.test(command) ||
        /\balarm\b.*\b(in|at|for)\b/.test(command)
    ) {
       setJarvisAlarm(command);

        return true;
    }

    // STOP MUSIC

    if (
        /\b(stop music|stop song|pause music)\b/.test(command)
    ) {

        stopJarvisMusic();

        return true;
    }

    // PLAY MUSIC

    if (
        /\b(play|listen to)\b.*\b(music|song|songs)\b/.test(command)
    ) {

        playJarvisMusic(command);

        return true;
    }

    // WEB SEARCH

    if (searchJarvisWeb(command)) {

        return true;
    }

    // OPEN APPLICATIONS

    if (/^(?:jarvis\s+)?open\s+/.test(command)) {
       if (openJarvisApp(command)) {

            return true;
        }

        localReply(
            "I do not have a launcher for that application yet."
        );

        return true;
    }

    return false;
}

// =====================================================
// 18. MAIN SEND MESSAGE FUNCTION
// =====================================================

async function sendMessage() {

    if (isProcessing) return;

    const userText = input?.value.trim() || "";

    if (!userText && !selectedImage) return;

    // Handle local commands first.

    if (!selectedImage) {
          const handled = await handleLocalCommand(userText);

        if (handled) {

            input.value = "";

            return;
        }
    }

    // API key check.

    if (!apiKey) {

        openSettings();

        return;
    }

    const prompt = userText ||
        "Please describe and analyze this image.";

    const imageFile = selectedImage;

    isProcessing = true;

    if (sendBtn) {

        sendBtn.disabled = true;

        sendBtn.textContent = "...";

    }

    updateSystem("thinking");
    setStatus(aiStatus, "PROCESSING", true);

    setStatus(networkStatus, "CONNECTING", true);

    userMessage(prompt);

    input.value = "";

    selectedImage = null;

    if (imgInput) {
        imgInput.value = "";
    }

    const loading = jarvisMessage("Thinking...");

    try {

        let imageData = null;

        if (imageFile) {

            imageData = await convertImage(imageFile);

        }

        const answer = await askGemini(
            prompt,
            imageData
        );

        if (loading) {
           loading.textContent = "JARVIS: " + answer;

        }

        conversation.push({

            role: "user",

            text: prompt

        });

        conversation.push({

            role: "model",

            text: answer

        });

        saveMemory();

        setStatus(aiStatus, "ONLINE", true);

        setStatus(networkStatus, "CONNECTED", true);

        updateSystem("idle");

        if (autoVoice?.checked) {

            speak(answer);
           }

    } catch (error) {

        console.error("JARVIS ERROR:", error);

        if (loading) {

            loading.textContent =
                "JARVIS ERROR: " + error.message;

            loading.classList.add("error");

        }

        setStatus(aiStatus, "ERROR", false);

        updateSystem("error");

    } finally {

        isProcessing = false;

        if (sendBtn) {

            sendBtn.disabled = false;

            sendBtn.textContent = "SEND";

        }

        input?.focus();
       }
}

// =====================================================
// 19. VOICE INPUT
// =====================================================

const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

function setupVoice() {

    if (!SpeechRecognition) {

        setStatus(
            voiceStatus,
            "NOT SUPPORTED",
            false
        );

        if (micBtn) {
            micBtn.disabled = true;
        }

        return;
    }

    recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
   recognition.continuous = false;

    recognition.interimResults = false;

    recognition.maxAlternatives = 1;

    recognition.onstart = () => {

        isListening = true;

        if (micBtn) {
            micBtn.textContent = "🔴 LISTENING";
        }

        setStatus(voiceStatus, "LISTENING", true);

        updateSystem("listening");
    };

    recognition.onresult = event => {

        const transcript =
            event.results[0][0].transcript.trim();

        if (transcript) {

            input.value = transcript;

            sendMessage();

        }
    };

    recognition.onerror = event => {
       console.warn("Microphone error:", event.error);

        isListening = false;

        setStatus(voiceStatus, "MIC ERROR", false);

        updateSystem("idle");

        if (micBtn) {
            micBtn.textContent = "🎤 VOICE";
        }
    };

    recognition.onend = () => {

        isListening = false;

        if (micBtn) {
            micBtn.textContent = "🎤 VOICE";
        }

        if (!isProcessing) {
            updateSystem("idle");
        }
    };
}

function startListening() {

    if (!recognition) {

        localReply(
            "Voice recognition is not supported in this browser."
           );

        return;
    }

    if (isListening || isProcessing) return;

    try {

        recognition.start();

    } catch (error) {

        console.warn("Voice start error:", error);

    }
}

// =====================================================
// 20. CAMERA
// =====================================================

if (camBtn && imgInput) {

    camBtn.addEventListener("click", () => {

        imgInput.click();

    });
   imgInput.addEventListener("change", event => {

        const file = event.target.files?.[0];

        if (!file) return;

        const supportedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!supportedTypes.includes(file.type)) {

            jarvisMessage(
                "Choose a JPG, PNG or WebP image."
            );

            imgInput.value = "";

            return;
        }

        if (file.size > CONFIG.MAX_IMAGE_SIZE) {

            jarvisMessage(
                "Image must be smaller than 5 MB."
            );

            imgInput.value = "";
           return;
        }

        selectedImage = file;

        jarvisMessage(
            "Image selected. Ask me a question and press SEND."
        );

        if (input) {
            input.placeholder = "Ask JARVIS about this image...";
        }

    });

}

// =====================================================
// 21. CLEAR CHAT
// =====================================================

function clearChat() {

    if (!confirm("Clear all JARVIS chat history?")) {
        return;
    }

    conversation = [];

    saveMemory();
   if (chat) {
        chat.innerHTML = "";
    }

    selectedImage = null;

    if (imgInput) {
        imgInput.value = "";
    }

    jarvisMessage("Chat cleared. Systems ready.");

    updateSystem("idle");
}

// =====================================================
// 22. EVENT LISTENERS
// =====================================================

if (sendBtn) {

    sendBtn.addEventListener("click", sendMessage);

}

if (input) {

    input.addEventListener("keydown", event => {

        if (event.key === "Enter") {
           event.preventDefault();

            sendMessage();

        }

    });

}

if (micBtn) {

    micBtn.addEventListener("click", startListening);

}

if (clearBtn) {

    clearBtn.addEventListener("click", clearChat);

}

if (settingsBtn) {

    settingsBtn.addEventListener("click", openSettings);

}

if (saveKeyBtn) {

    saveKeyBtn.addEventListener("click", saveAPIKey);
   if (closeSettingsBtn) {

    closeSettingsBtn.addEventListener("click", closeSettings);

}

if (stopVoiceBtn) {

    stopVoiceBtn.addEventListener("click", stopVoice);

}

if (apiKeyInput) {

    apiKeyInput.addEventListener("keydown", event => {

        if (event.key === "Enter") {
            saveAPIKey();
        }

    });

}

// =====================================================
// 23. INITIALIZE JARVIS 
// =====================================================

function initializeJarvis() {

    loadMemory();

    restoreChat();

    setupVoice();

    updateSystem("idle");

    setStatus(networkStatus, "READY", true);

    setStatus(aiStatus, "WAITING FOR API KEY", false);

    setStatus(voiceStatus, "READY", true);

    if (conversation.length === 0) {

        jarvisMessage(
            "Hello! I am JARVIS, your personal AI assistant. How can I help you today?"
        );

    }
   // Request notification permission only after
    // the user interacts with the website.

    if (!apiKey) {

        openSettings();

    }

    console.log("JARVIS SYSTEM INITIALIZED");

}

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        initializeJarvis
    );

} else {

    initializeJarvis();

}
   
