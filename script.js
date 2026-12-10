/* ==============================================
   JARVIS AI ASSISTANT
   Gemini 3.5 Flash-Lite
   Chat + Memory + Voice + Vision
============================================== */

"use strict";

// ==============================================
// 1. HTML ELEMENTS
// ==============================================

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

// ==============================================
// 2. CONFIGURATION
// ==============================================

const CONFIG = {
    MODEL: "gemini-3.5-flash-lite",

    API_URL:
        "https://generativelanguage.googleapis.com/v1beta/models/",

    HISTORY_KEY: "jarvis_chat_history",

    MAX_HISTORY: 12,

    MAX_IMAGE_SIZE: 5 * 1024 * 1024,

    TIMEOUT: 45000
};

// ==============================================
// 3. APPLICATION STATE
// ==============================================

let apiKey = "";

let conversation = [];

let selectedImage = null;

let isProcessing = false;

let recognition = null;

let isListening = false;

// ==============================================
// 4. SYSTEM STATUS
// ==============================================

function setStatus(element, message, success = true) {
    if (!element) return;

    element.textContent = "● " + message;
    element.className = success ? "on" : "off";
}

function updateSystem(state) {
    const states = {
        idle: ["CORE ACTIVE", "● SYSTEM ONLINE"],
        listening: ["LISTENING...", "● VOICE ACTIVE"],
        thinking: ["PROCESSING...", "● AI THINKING"],
        error: ["SYSTEM ERROR", "● CHECK CONNECTION"]
    };

    const current = states[state] || states.idle;

    coreStatus.textContent = current[0];
    systemLabel.textContent = current[1];
}

// ==============================================
// 5. CHAT DISPLAY
// ==============================================

function addMessage(text, type = "ai") {
    const message = document.createElement("div");

    message.className = "msg " + type;

    // Safe text output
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

// ==============================================
// 6. CHAT MEMORY
// ==============================================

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

// ==============================================
// 7. API KEY SETTINGS
// ==============================================

function openSettings() {
    if (!apiDialog.open) {
        apiDialog.showModal();
    }

    apiKeyInput.focus();
}

function saveAPIKey() {
    const enteredKey = apiKeyInput.value.trim();

    if (!enteredKey) {
        keyStatus.textContent =
            "Please enter your Gemini API key.";

        return;
    }

    apiKey = enteredKey;

    // API key is kept only in JavaScript memory.
    // Never save it in localStorage or sessionStorage.

    apiKeyInput.value = "";

    keyStatus.textContent = "API key entered.";

    setStatus(aiStatus, "READY", true);

    apiDialog.close();

    jarvisMessage(
        "API key entered. Ready to connect."
    );

    input.focus();
}

function closeSettings() {
    apiDialog.close();
}

function clearAPIKey() {
    apiKey = "";

    keyStatus.textContent = "API key cleared.";

    setStatus(aiStatus, "WAITING FOR KEY", false);

    openSettings();
}

// ==============================================
// 8. GEMINI AI REQUEST
// ==============================================

async function askGemini(userText, image = null) {

    if (!apiKey) {
        throw new Error("API key missing.");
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
            parts: [
                {
                    text: item.text
                }
            ]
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
                            "Never call yourself KALKI. " +
                            "Answer accurately and clearly. " +
                            "Use simple explanations when appropriate. " +
                            "Explain educational questions step by step. " +
                            "Never pretend to perform actions you cannot perform."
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
                    maxOutputTokens: 1024
                }

            })

        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data?.error?.message ||
                "Gemini API request failed. Check your API key and model."
            );
        }

        const answer = data?.candidates?.[0]?.content?.parts
            ?.map(part => part.text || "")
            .join("")
            .trim();

        if (!answer) {
            throw new Error(
                "JARVIS received an empty response."
            );
        }

        return answer;

    } catch (error) {

        if (error.name === "AbortError") {
            throw new Error(
                "Request timed out. Check your internet."
            );
        }

        throw error;

    } finally {
        clearTimeout(timeout);
    }
}

// ==============================================
// 9. IMAGE CONVERSION
// ==============================================

function convertImage(file) {

    return new Promise((resolve, reject) => {

        if (!file || !file.type.startsWith("image/")) {
            reject(new Error("Please select a valid image."));
            return;
        }

        const supportedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!supportedTypes.includes(file.type)) {
            reject(new Error(
                "Please use a JPG, PNG or WebP image."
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

// ==============================================
// 10. SEND MESSAGE
// ==============================================

async function sendMessage() {

    if (isProcessing) return;

    const userText = input.value.trim();

    if (!userText && !selectedImage) return;

    if (!apiKey) {
        openSettings();
        return;
    }

    const prompt = userText ||
        "Please describe and analyze this image.";

    const imageFile = selectedImage;

    isProcessing = true;

    sendBtn.disabled = true;
    sendBtn.textContent = "...";

    updateSystem("thinking");

    setStatus(aiStatus, "PROCESSING", true);
    setStatus(networkStatus, "CONNECTING", true);

    userMessage(
        userText || "Please analyze this image."
    );

    input.value = "";
    selectedImage = null;
    imgInput.value = "";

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

        loading.textContent = "JARVIS: " + answer;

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

        if (autoVoice.checked) {
            speak(answer);
        }

    } catch (error) {

        console.error("JARVIS ERROR:", error);

        loading.textContent =
            "JARVIS ERROR: " + error.message;

        loading.className = "msg error";

        setStatus(aiStatus, "ERROR", false);

        updateSystem("error");

    } finally {

        isProcessing = false;

        sendBtn.disabled = false;
        sendBtn.textContent = "SEND";

        input.focus();
    }
}

// ==============================================
// 11. VOICE OUTPUT
// ==============================================

function speak(text) {

    if (!("speechSynthesis" in window)) {
        setStatus(voiceStatus, "NOT SUPPORTED", false);
        return;
    }

    window.speechSynthesis.cancel();

    const speech =
        new SpeechSynthesisUtterance(text);

    speech.lang = "en-IN";
    speech.rate = 1;
    speech.pitch = 1;

    speech.onstart = () => {
        setStatus(voiceStatus, "SPEAKING", true);
    };

    speech.onend = () => {
        setStatus(voiceStatus, "READY", true);
    };

    speech.onerror = error => {
        console.warn("Voice error:", error);

        setStatus(voiceStatus, "VOICE ERROR", false);
    };

    window.speechSynthesis.speak(speech);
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

// ==============================================
// 12. VOICE INPUT
// ==============================================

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

        micBtn.disabled = true;

        return;
    }

    recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {

        isListening = true;

        micBtn.textContent = "🔴 LISTENING";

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

        micBtn.textContent = "🎤 VOICE";
    };

    recognition.onend = () => {

        isListening = false;

        micBtn.textContent = "🎤 VOICE";

        if (!isProcessing) {
            updateSystem("idle");
        }
    };
}

function startListening() {

    if (!recognition) {
        jarvisMessage(
            "Voice recognition is not supported in this browser."
        );
        return;
    }

    if (isListening || isProcessing) return;

    if (!apiKey) {
        openSettings();
        return;
    }

    try {
        recognition.start();
    } catch (error) {
        console.warn("Microphone error:", error);
    }
}

// ==============================================
// 13. CAMERA / IMAGE PICKER
// ==============================================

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
        jarvisMessage("Choose a JPG, PNG or WebP image.");
        imgInput.value = "";
        return;
    }

    if (file.size > CONFIG.MAX_IMAGE_SIZE) {
        jarvisMessage("Image must be smaller than 5 MB.");
        imgInput.value = "";
        return;
    }

    selectedImage = file;

    jarvisMessage(
        "Image selected. Ask me a question about it and press SEND."
    );

    input.placeholder = "Ask JARVIS about this image...";
});

// ==============================================
// 14. CLEAR CHAT
// ==============================================

function clearChat() {

    if (!confirm(
        "Are you sure you want to clear chat history?"
    )) {
        return;
    }

    conversation = [];

    saveMemory();

    chat.innerHTML = "";

    selectedImage = null;

    imgInput.value = "";

    jarvisMessage("Chat cleared. Systems ready.");

    updateSystem("idle");
}

// ==============================================
// 15. EVENT LISTENERS
// ==============================================

sendBtn.addEventListener("click", sendMessage);

input.addEventListener("keydown", event => {

    if (event.key === "Enter") {
        event.preventDefault();
        sendMessage();
    }
});

micBtn.addEventListener("click", startListening);

clearBtn.addEventListener("click", clearChat);

settingsBtn.addEventListener("click", openSettings);

saveKeyBtn.addEventListener("click", saveAPIKey);

closeSettingsBtn.addEventListener("click", closeSettings);

stopVoiceBtn.addEventListener("click", stopVoice);

apiKeyInput.addEventListener("keydown", event => {

    if (event.key === "Enter") {
        saveAPIKey();
    }
});

// ==============================================
// 16. INITIALIZATION
// ==============================================

function initializeJarvis() {

    loadMemory();

    restoreChat();

    setupVoice();

    if (conversation.length === 0) {
        jarvisMessage(
            "Hello! JARVIS systems are online. How may I assist you?"
        );
    }

    updateSystem("idle");

    setStatus(networkStatus, "READY", true);

    setStatus(
        aiStatus,
        "WAITING FOR API KEY",
        false
    );

    // Ask for API key every time the app opens.
    openSettings();

    console.log("JARVIS INITIALIZED");
}

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        initializeJarvis
    );

} else {

    initializeJarvis();
}
