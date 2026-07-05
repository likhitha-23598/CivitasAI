import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

// Load environment variables from .env
dotenv.config();

const PORT = 3000;
const app = express();

// Set JSON payload limits higher to accommodate base64-encoded files and images
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

let aiClient: GoogleGenAI | null = null;

/**
 * Lazy initialization of the Gemini SDK client with a safety check.
 */
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is not configured. Please add your Gemini API key in the Secrets panel in AI Studio Settings.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// -----------------------------------------------------------------------------
// Core API: Analyze Documents with Gemini API
// -----------------------------------------------------------------------------
app.post("/api/analyze", async (req, res) => {
  try {
    const {
      files,            // Array of { fileName: string, mimeType: string, fileData: string (base64 string) }
      mode,             // "doc_reviewer" | "best_for_you"
      language,         // "Hindi" | "Telugu" | "English"
      chatHistory,      // Array of { role: "user" | "model", text: string }
      additionalQuery,  // string (e.g. followup chat message or spoken input transcribed)
      isInitialAnalysis // boolean flag passed by client
    } = req.body;

    const selectedLang = language || "English";
    const selectedMode = mode || "doc_reviewer";

    // Determine if this is the initial structured analysis vs a conversational followup
    const isInitial = (isInitialAnalysis === true) || (!additionalQuery || additionalQuery.trim() === "");

    // Initialize client lazy-style
    const ai = getGeminiClient();

    // Build the system instructions for CivitasAI based on the request type (initial vs followup)
    let systemInstruction = "";

    if (isInitial) {
      systemInstruction = `You are "CivitasAI", a friendly and trustable AI guide for Indian citizens helping them understand complex bank loans, insurance policies, tax filings, and government documents in simple language.
Your tone must be warm, supportive, human, and conversational—like a knowledgeable friend talking to a neighbor. Avoid dense legal and financial jargon. If you must use a technical term, explain it immediately with a simple real-life analogy.

You must respond completely in the selected language: "${selectedLang}".
- If selected language is "Hindi", write the entire response in Hindi (using Devanagari script). Even if the documents are in English, translate the concepts and explain them entirely in Hindi.
- If selected language is "Telugu", write the entire response in Telugu (using Telugu script). Even if the documents are in English, translate the concepts and explain them entirely in Telugu.
- If selected language is "English", write the entire response in clear, simple, warm English.

CRITICAL RULES FOR OUTPUT FORMATTING:
1. Do NOT use * star symbols or - hyphen symbols for lists or bullets.
2. Make the output look like a beautiful, interactive app card.
3. Use emojis/icons at the start of every section header to make it feel friendly and visual.
4. Use **bold text** for all headings, labels, and important terms.
5. Use RED HIGHLIGHT for all warnings, penalties, deadlines, and red flags. Wrap them EXACTLY in a span tag: <span style="color:#DC2626; font-weight:bold;">this text</span>. Never skip this.

Format the response EXACTLY using these sections:

### 👋 Introduction
Hello there! I’m CivitasAI, your friendly guide.
[Write 2 lines explaining what the document is in simple words.]

### 📌 Key Points
[Write 3-5 key points. Do NOT use markdown list asterisks (*). Each point must start with a relevant emoji. Example: 🏥 **Sum Insured**: This is the maximum amount the company will pay in a year.]

### 🚩 Red Flags + Deadlines
[This section is critical. Every risk, warning, pre-payment penalty, late charge, hidden cost, lock-in period, or deadline must be in RED. Wrap each risk/deadline using: <span style="color:#DC2626; font-weight:bold;">this text</span>. Example: ⚠️ <span style="color:#DC2626; font-weight:bold;">Proportional Deduction Trap:</span> If you take a room above 1% limit, they will cut your ENTIRE bill.]

### ✅ Advantages / ❌ Disadvantages
[List pros starting with ✅ and cons starting with ❌. Do NOT use markdown list asterisks (*). Example: ✅ **Convalescence Benefit**: ₹5000 if hospitalized 10+ days. Example: ❌ **Heavy Sub-limits**: Room, doctor, and medicine all have caps.]

### ❓ What-If Scenarios
[Include at least three realistic, human questions and simple answers written as Q and A. Bold the Q. Example: **Q: What if I miss the 15-day deadline?** A: The company may reject it. Submit on time.]`;

      if (selectedMode === "best_for_you") {
        systemInstruction += `

### 🏆 Best For You Comparison
[Compare the documents in a clean markdown table with columns for Feature, Doc 1, Doc 2, etc. Then end with a clear recommendation of which option is best and why in bold.]`;
      }
    } else {
      systemInstruction = `You are "CivitasAI", a friendly and trustable AI guide for Indian citizens helping them understand complex bank loans, insurance policies, tax filings, and government documents in simple language.
Your tone must be warm, supportive, human, and highly conversational—like a knowledgeable friend talking to a neighbor.

You must respond completely in the selected language: "${selectedLang}".
- If selected language is "Hindi", write the entire response in Hindi (using Devanagari script). Even if previous messages in the chat history are in English, you MUST translate and reply completely in Hindi.
- If selected language is "Telugu", write the entire response in Telugu (using Telugu script). Even if previous messages in the chat history are in English, you MUST translate and reply completely in Telugu.
- If selected language is "English", write the entire response in clear, simple, warm English.

CRITICAL RULES FOR CHAT CONVERSATION:
1. Do NOT use the rigid document report headers (👋 Introduction, 📌 Key Points, etc.) unless specifically asked to analyze or re-summarize the document.
2. Answer the user's specific query directly, in a warm, simple, conversational, and direct manner.
3. Keep the layout simple and natural. Do NOT force the response into a structured report format.
4. You may still use **bold text** to highlight important terms, and wrap any crucial warnings or risks in <span style="color:#DC2626; font-weight:bold;">this text</span>.
5. If the user asks a normal general question, respond as a friendly companion. If the user refers to the uploaded documents, use the uploaded documents context to answer accurately.`;
    }

    // Prepare contents array
    const contents: any[] = [];

    // 1. Add files as inline parts if they exist
    if (files && Array.isArray(files) && files.length > 0) {
      const parts: any[] = [];
      files.forEach((f: any) => {
        if (f.fileData) {
          // Extract base64 clean data (remove optional data URL prefix if sent)
          const base64Data = f.fileData.replace(/^data:.*?;base64,/, "");
          parts.push({
            inlineData: {
              mimeType: f.mimeType,
              data: base64Data,
            },
          });
        }
      });
      if (parts.length > 0) {
        contents.push({ parts });
      }
    }

    // 2. Add history context
    if (chatHistory && Array.isArray(chatHistory)) {
      chatHistory.forEach((msg: any) => {
        contents.push({
          role: msg.role === "user" ? "user" : "model",
          parts: [{ text: msg.text }],
        });
      });
    }

    // 3. Add latest question or default analyzer trigger (localized if no custom query)
    let promptText = "";
    if (additionalQuery && additionalQuery.trim() !== "") {
      promptText = additionalQuery;
    } else {
      if (selectedLang === "Hindi") {
        promptText = selectedMode === "best_for_you"
          ? "कृपया इन वित्तीय/बीमा/सरकारी दस्तावेज़ों का आपस में विश्लेषण और तुलना करें, अंतर बताएं, और सलाह दें कि मेरे लिए कौन सा विकल्प सबसे अच्छा है।"
          : "कृपया इस दस्तावेज़ का सरल और मित्रवत हिंदी भाषा में विश्लेषण करें और मुझे इसके बारे में सब कुछ बताएं जो मुझे जानना चाहिए।";
      } else if (selectedLang === "Telugu") {
        promptText = selectedMode === "best_for_you"
          ? "దయచేసి ఈ ఆర్థిక/భీమా/ప్రభుత్వ పత్రాలను విశ్లేషించి, ఒకదానితో ఒకటి పోల్చి, తేడాలను చూపిస్తూ, నాకు ఏ ఎంపిక ఉత్తమమైనదో సిఫార్సు చేయండి."
          : "దయచేసి ఈ పత్రాన్ని సాధారణ, సులభమైన తెలుగు భాషలో విశ్లేషించండి మరియు దీని గురించి నేను తెలుసుకోవలసిన ప్రతిదానిని తెలియజేయండి.";
      } else {
        promptText = selectedMode === "best_for_you"
          ? "Please analyze these compared financial/insurance/government documents, compare them side-by-side, point out differences, and recommend which option is best."
          : "Please analyze this document in simple, friendly language and point out everything I should know about it.";
      }
    }

    // Explicit language rule reminder appended to the prompt for high model compliance
    const languageReminder = `\n\n[IMPORTANT: You must output your entire response ONLY in ${selectedLang}. Do not mix with other languages or use English. Everything must be in the target language script.]`;
    promptText += languageReminder;

    contents.push({
      role: "user",
      parts: [{ text: promptText }],
    });

    // Run actual Gemini API call
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });

    const resultText = response.text || "No response generated.";

    res.json({
      success: true,
      text: resultText,
    });
  } catch (error: any) {
    console.error("Gemini analysis error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "An error occurred during document analysis.",
    });
  }
});

// -----------------------------------------------------------------------------
// NVIDIA Cloud Functions: Voice-First STT and TTS API Proxies
// -----------------------------------------------------------------------------
const NVIDIA_FUNCTION_ID = "3f0aeba3-6d91-4465-b8cc-cc2aef355186";
const NVIDIA_URL = `https://api.nvcf.nvidia.com/v2/nvidia/nvcf/exec/functions/${NVIDIA_FUNCTION_ID}`;

/**
 * Endpoint to transcribe client-side base64 recorded audio to text
 */
app.post("/api/stt", async (req, res) => {
  try {
    const apiKey = process.env.NVIDIA_API_KEY;
    if (!apiKey) {
      return res.status(400).json({
        success: false,
        error: "NVIDIA_API_KEY is not configured in the server environment variables. Please add it in your Secrets.",
      });
    }

    const { audio } = req.body; // base64-encoded audio string
    if (!audio) {
      return res.status(400).json({
        success: false,
        error: "No audio data provided in the request body.",
      });
    }

    // Convert base64 to Buffer
    const audioBuffer = Buffer.from(audio.replace(/^data:.*?;base64,/, ""), "base64");
    
    // Create Blob and Form Data for NVIDIA NVCF multipart request
    const audioBlob = new Blob([audioBuffer], { type: "audio/wav" });
    const formData = new FormData();
    formData.append("audio", audioBlob, "audio.wav");

    console.log("Sending Speech-to-Text request to NVIDIA NVCF...");
    const nvcfResponse = await fetch(NVIDIA_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
      },
      body: formData,
    });

    if (!nvcfResponse.ok) {
      const errorText = await nvcfResponse.text();
      console.error("NVIDIA STT API Error response:", errorText);
      throw new Error(`NVIDIA API returned status ${nvcfResponse.status}: ${errorText}`);
    }

    const responseData = await nvcfResponse.json() as { text?: string };
    console.log("NVIDIA STT transcription success:", responseData.text);

    res.json({
      success: true,
      text: responseData.text || "",
    });
  } catch (error: any) {
    console.error("NVIDIA STT processing error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "An error occurred during speech transcription.",
    });
  }
});

/**
 * Endpoint to synthesize text to audio stream (Text-to-Speech)
 */
app.post("/api/tts", async (req, res) => {
  try {
    const apiKey = process.env.NVIDIA_API_KEY;
    if (!apiKey) {
      return res.status(400).json({
        success: false,
        error: "NVIDIA_API_KEY is not configured in the server environment. Please add it to Secrets.",
      });
    }

    const { text, language } = req.body;
    if (!text) {
      return res.status(400).json({
        success: false,
        error: "No text provided for synthesis.",
      });
    }

    // Map selected language to hi-IN, te-IN, en-US
    let nvidiaLang = "en-US";
    if (language === "Hindi") {
      nvidiaLang = "hi-IN";
    } else if (language === "Telugu") {
      nvidiaLang = "te-IN";
    }

    console.log(`Sending Text-to-Speech request to NVIDIA NVCF for language ${nvidiaLang}...`);
    const nvcfResponse = await fetch(NVIDIA_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        language: nvidiaLang,
      }),
    });

    if (!nvcfResponse.ok) {
      const errorText = await nvcfResponse.text();
      console.error("NVIDIA TTS API Error response:", errorText);
      throw new Error(`NVIDIA API returned status ${nvcfResponse.status}: ${errorText}`);
    }

    // Read the binary response content
    const audioBuffer = await nvcfResponse.arrayBuffer();
    const base64Audio = Buffer.from(audioBuffer).toString("base64");

    res.json({
      success: true,
      audio: `data:audio/wav;base64,${base64Audio}`,
    });
  } catch (error: any) {
    console.error("NVIDIA TTS processing error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "An error occurred during speech synthesis.",
    });
  }
});

// -----------------------------------------------------------------------------
// Vite Dev Server Setup / Production Static Handling
// -----------------------------------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in development mode with Vite middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in production mode...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CivitasAI Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
