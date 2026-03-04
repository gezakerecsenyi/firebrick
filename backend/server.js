import express from 'express';
import { analyzeAIUsage } from './geminiService.js';

const app = express();
const PORT = 3100;

app.use(express.json({ limit: '1mb' }));

// Allow extension/background fetches (and local dev) to read responses.
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.post('/analyze', async (req, res) => {
  try {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt : '';
    const responseText = typeof req.body?.responseText === 'string' ? req.body.responseText : '';

    const result = await analyzeAIUsage(prompt, responseText);
    const rawDeltas = result?.deltas || {};
    const deltas = {
      learning: typeof rawDeltas.learning === 'number' ? rawDeltas.learning : 0,
      collaboration: typeof rawDeltas.collaboration === 'number' ? rawDeltas.collaboration : 0,
      social: typeof rawDeltas.social === 'number' ? rawDeltas.social : 0,
    };
    const accomplishments = {
      quizmaster: !!result?.accomplishments?.quizmaster,
      collaborator: !!result?.accomplishments?.collaborator,
      mistakeMechanic: !!result?.accomplishments?.mistakeMechanic,
    };
    const feedback = typeof result?.feedback === 'string' && result.feedback.trim() ? result.feedback.trim() : null;

    console.log('Analysis deltas:', deltas, 'accomplishments:', accomplishments);
    res.json({ deltas, accomplishments, feedback });
  } catch (err) {
    console.error('Analyze error:', err);
    res.status(500).json({ error: err?.message || 'Unknown error' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
