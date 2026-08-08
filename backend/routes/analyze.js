const express = require("express");
const router = express.Router();
const geminiService = require("../services/geminiService");

router.post("/", async (req, res) => {
  try {
    const { transcript } = req.body || {};

    if (!transcript || typeof transcript !== "string" || transcript.trim() === "") {
      return res.status(400).json({ error: "transcript is required" });
    }

    console.log(`[POST /analyze] Processing transcript request (${transcript.length} characters)...`);

    const result = await geminiService.analyzeTranscript(transcript);
    console.log("[POST /analyze] Successfully analyzed transcript");

    return res.status(200).json(result);
  } catch (error) {
    console.error("[POST /analyze] Error analyzing transcript:", error.message);

    const responsePayload = {
      error: error.message || "Internal server error",
    };

    if (error.rawText) {
      responsePayload.raw = error.rawText;
    }

    return res.status(500).json(responsePayload);
  }
});

module.exports = router;
