const analyzeTranscript = async (transcript) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is not set");
  }

  const prompt = `You are a meeting analysis assistant. Analyze the meeting transcript below and output ONLY valid JSON matching this exact structure — no markdown, no explanation, no code fences:

{
  "summary": "",
  "overall_tone": "",
  "key_decisions": [],
  "action_items": [{"task": "", "owner": "", "deadline": "", "priority": ""}],
  "follow_up_email": ""
}

Rules:
- overall_tone: one of "positive", "neutral", or "tense" — based on how the discussion sounded, not the content itself
- key_decisions: only firm conclusions, not discussion points
- action_items: only if a task has a clear owner or implied owner
- priority: one of "high", "medium", "low" — based on urgency/deadline proximity mentioned in the transcript
- If owner/deadline isn't mentioned, use "not specified"
- follow_up_email: professional tone, recap decisions + tasks, sign off generically

Transcript:
${transcript}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: prompt,
            },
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
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error("No response text received from Gemini API");
  }

  // Strip markdown code fences (```json and ```) from the response text
  const cleanedText = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleanedText);
  } catch (parseError) {
    const error = new Error(`Failed to parse Gemini response as JSON: ${parseError.message}`);
    error.rawText = rawText;
    throw error;
  }
};

module.exports = {
  analyzeTranscript,
};
