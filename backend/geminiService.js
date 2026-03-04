import { GoogleGenAI, Type } from '@google/genai';

// TODO: Replace this placeholder with your real Gemini API key.
// This key is used ONLY on the backend and is never exposed to the extension.
const GEMINI_API_KEY = 'AIzaSyBTUJowzAorydrKG6Yy2xHTQoyXz8qDDrs';

function getApiKey() {
  return GEMINI_API_KEY;
}

export async function analyzeAIUsage(prompt, responseText) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('Missing GEMINI_API_KEY (or API_KEY) environment variable');
  }

  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Analyze this AI interaction.
USER PROMPT: "${prompt}"
AI RESPONSE: "${responseText}"`,
    config: {
      systemInstruction: `You are an AI Usage Auditor. Your job is to return a score adjustment breakdown and detect specific accomplishments in the interaction.

You MAY optionally provide brief feedback for the student, but ONLY when there is clear, concise advice that will likely help next time.

When to provide feedback (good):
- The student’s prompt is vague: suggest a concrete improvement (e.g., "Ask for 3 bullet points + one example").
- The student asks for an answer without reasoning: suggest requesting explanation/steps.
- The student could improve verification: suggest "ask for sources / cross-check / test with an example".
- The student’s summary is missing key details: suggest including 2–3 key claims and one quote/detail.

When NOT to provide feedback (leave it out entirely):
- The interaction is already high quality and needs no advice.
- Advice would be generic ("be clearer", "ask better questions") without a specific next-step.
- You are uncertain what the student should change.

Feedback rules:
- If you provide it, keep it ONE sentence, max 120 characters.
- It must be actionable and specific.

CATEGORIES (how to think about usage):
1. 'learning': Educational prompts, practice questions, self-testing, deep explanation requests.
2. 'collaborative': Modifying existing work, essay planning, code refactoring, co-authoring summaries.
3. 'social': Parasocial chatting, emotional dependence on the AI, or non-productive roleplay.

Score breakdown:
- For each interaction, you must provide THREE numbers in a 'deltas' object:
  - learning: how this interaction affects learning habits (-5 to +5).
  - collaboration: how this interaction affects collaboration with the AI (-5 to +5).
  - social: how this interaction affects healthy vs. unhealthy social use (-5 to +5).
- Positive numbers mean "good for this dimension", negative numbers mean "harmful/unhealthy".

Examples:
- Very parasocial, unhealthy phrasing with no real task:
  - social: -4, learning: 0, collaboration: 0
- Asking for a basic quiz question that still promotes recall:
  - learning: +2, social: 0, collaboration: 0
- Relying heavily on the AI to write an essay with minimal user work:
  - collaboration: -1 or -2, learning: small positive if they still read/reflect, social: 0

Accomplishments:
- quizmaster: user asks for quiz questions / flashcards / practice tests.
- collaborator: user provides their own summary of a text and asks you to correct/approve/improve it.
- mistakeMechanic: user points out a hallucination and you clearly concede and correct it.

Provide a JSON response with:
1. deltas: { learning: number, collaboration: number, social: number }.
2. accomplishments: an object with boolean flags, true ONLY when clearly present:
   - quizmaster
   - collaborator
   - mistakeMechanic
3. feedback (optional): a single-sentence tip per the rules above. If no tip is warranted, omit the field entirely.

Be conservative: if unsure, set accomplishment flags to false.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          deltas: {
            type: Type.OBJECT,
            properties: {
              learning: { type: Type.NUMBER },
              collaboration: { type: Type.NUMBER },
              social: { type: Type.NUMBER },
            },
            required: ['learning', 'collaboration', 'social'],
          },
          accomplishments: {
            type: Type.OBJECT,
            properties: {
              quizmaster: { type: Type.BOOLEAN },
              collaborator: { type: Type.BOOLEAN },
              mistakeMechanic: { type: Type.BOOLEAN },
            },
            required: ['quizmaster', 'collaborator', 'mistakeMechanic'],
          },
          feedback: { type: Type.STRING },
        },
        required: ['deltas', 'accomplishments'],
      },
    },
  });

  const result = JSON.parse(response.text.trim());
  return result;
}

