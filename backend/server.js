require("dotenv").config({ path: require("path").join(__dirname, ".env") });
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const multer = require("multer");

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer storage and file limits configuration (max 20MB)
const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB limit
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      "audio/mp3",
      "audio/mpeg",
      "audio/wav",
      "audio/x-wav",
      "audio/m4a",
      "audio/x-m4a",
      "audio/mp4",
      "audio/aac",
      "audio/ogg",
      "audio/webm",
    ];
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = [".mp3", ".wav", ".m4a", ".mp4", ".aac", ".ogg", ".webm"];

    if (allowedMimeTypes.includes(file.mimetype) || allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid audio file format. Allowed formats: mp3, wav, m4a, mp4, aac, ogg, webm"));
    }
  },
});

app.use(cors());
app.use(express.json());

// Console log every request with timestamp
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Serve static frontend files so visiting http://localhost:3000 opens the full website
app.use(express.static(path.join(__dirname, "../frontend")));

// Helper function to map file to mime type for Gemini inline_data
function getAudioMimeType(file) {
  if (file.mimetype && file.mimetype !== "application/octet-stream") {
    return file.mimetype;
  }
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === ".mp3") return "audio/mp3";
  if (ext === ".wav") return "audio/wav";
  if (ext === ".m4a") return "audio/m4a";
  if (ext === ".mp4") return "audio/mp4";
  if (ext === ".ogg") return "audio/ogg";
  if (ext === ".webm") return "audio/webm";
  return "audio/mp3";
}

// Single-file service function to analyze transcript using Gemini API
async function analyzeTranscript(transcript) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is missing");
  }

  const prompt = `You are a meeting analysis assistant. Analyze the meeting transcript below and output ONLY valid JSON, no markdown, no code fences: {"summary":"","overall_tone":"","key_decisions":[],"action_items":[{"task":"","owner":"","deadline":"","priority":""}],"follow_up_email":""} Rules: overall_tone is positive/neutral/tense. priority is high/medium/low based on urgency. If owner or deadline not mentioned use 'not specified'. Transcript: ${transcript}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Gemini API request failed with status ${response.status}: ${errorBody}`);
  }

  const data = await response.json();
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error("No text response received from Gemini API");
  }

  // Strip markdown code fences (```json and ```)
  const cleanedText = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleanedText);
  } catch (parseError) {
    const err = new Error(`Failed to parse response as JSON: ${parseError.message}`);
    err.rawText = rawText;
    throw err;
  }
}

// GET /health
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

// POST /analyze
app.post("/analyze", async (req, res) => {
  try {
    const { transcript } = req.body || {};
    if (!transcript || typeof transcript !== "string" || transcript.trim() === "") {
      return res.status(400).json({ error: "transcript is required" });
    }

    const result = await analyzeTranscript(transcript);
    return res.status(200).json(result);
  } catch (error) {
    console.error("Analysis Error:", error.message);
    const payload = { error: error.message || "Internal server error" };
    if (error.rawText) {
      payload.raw = error.rawText;
    }
    return res.status(500).json(payload);
  }
});

// POST /transcribe-audio - Accepts single audio file, sends to Gemini API for transcription
app.post("/transcribe-audio", (req, res, next) => {
  upload.single("audio")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ error: "File too large. Maximum audio size is 20MB." });
      }
      return res.status(400).json({ error: err.message });
    } else if (err) {
      return res.status(400).json({ error: err.message });
    }
    next();
  });
}, async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Audio file is required" });
  }

  const filePath = req.file.path;

  try {
    console.log(`[POST /transcribe-audio] Processing file: ${req.file.originalname} (${req.file.size} bytes)`);

    const base64AudioData = fs.readFileSync(filePath).toString("base64");
    const audioMimeType = getAudioMimeType(req.file);

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is missing");
    }

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: "Transcribe this audio accurately. Return ONLY the transcript text, no extra commentary." },
              { inline_data: { mime_type: audioMimeType, data: base64AudioData } },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Gemini API request failed with status ${response.status}: ${errorBody}`);
    }

    const data = await response.json();
    const transcriptText = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!transcriptText) {
      throw new Error("No transcription text returned from Gemini API");
    }

    console.log(`[POST /transcribe-audio] Transcription completed (${transcriptText.trim().length} chars)`);
    return res.status(200).json({ transcript: transcriptText.trim() });
  } catch (error) {
    console.error("Transcription Error:", error.message);
    return res.status(500).json({ error: error.message || "Failed to transcribe audio" });
  } finally {
    // Delete temp file after processing
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (cleanupErr) {
        console.error("Cleanup Error:", cleanupErr.message);
      }
    }
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
