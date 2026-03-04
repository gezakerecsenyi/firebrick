const SERVER_URL = 'http://localhost:3100/analyze';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const BASE_VITALITY = 90;

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function iconPathForVitality(vitality) {
  if (vitality > 50) return 'icon_happy.png';
  if (vitality > 20) return 'icon_neutral.png';
  return 'icon_sick.png';
}

function updateActionIcon(vitality) {
  if (!chrome.action || !chrome.action.setIcon) return;
  const path = iconPathForVitality(vitality);
  chrome.action.setIcon({ path });
}

function updateActionIconFromStorage() {
  chrome.storage.local.get(['vitality'], (data) => {
    const v = typeof data.vitality === 'number' ? data.vitality : BASE_VITALITY;
    updateActionIcon(v);
  });
}

if (chrome.runtime && chrome.runtime.onStartup) {
  chrome.runtime.onStartup.addListener(updateActionIconFromStorage);
}
if (chrome.runtime && chrome.runtime.onInstalled) {
  chrome.runtime.onInstalled.addListener(updateActionIconFromStorage);
}

function computeScoresFromAdjustments(adjustments, now) {
  const cutoff = now - WEEK_MS;
  const cleaned = (Array.isArray(adjustments) ? adjustments : []).filter(
    (a) =>
      a &&
      typeof a.ts === 'number' &&
      typeof a.learningDelta === 'number' &&
      typeof a.collaborationDelta === 'number' &&
      typeof a.socialDelta === 'number' &&
      a.ts >= cutoff
  );
  const sums = cleaned.reduce(
    (acc, a) => {
      acc.learning += a.learningDelta;
      acc.collaboration += a.collaborationDelta;
      acc.social += a.socialDelta;
      return acc;
    },
    { learning: 0, collaboration: 0, social: 0 }
  );

  const learningScore = clamp(BASE_VITALITY + sums.learning, 0, 100);
  const collaborationScore = clamp(BASE_VITALITY + sums.collaboration, 0, 100);
  const socialScore = clamp(BASE_VITALITY + sums.social, 0, 100);
  const overall = Math.round((learningScore + collaborationScore + socialScore) / 3);

  return {
    overall,
    learning: learningScore,
    collaboration: collaborationScore,
    social: socialScore,
    cleanedAdjustments: cleaned,
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== 'ANALYZE_INTERACTION') return;

  fetch(SERVER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: message.prompt, responseText: message.responseText }),
  })
    .then((res) => (res.ok ? res.json() : Promise.reject(res)))
    .then((data) => {
      const rawDeltas = data?.deltas || {};
      const learningDelta = typeof rawDeltas.learning === 'number' ? rawDeltas.learning : 0;
      const collaborationDelta = typeof rawDeltas.collaboration === 'number' ? rawDeltas.collaboration : 0;
      const socialDelta = typeof rawDeltas.social === 'number' ? rawDeltas.social : 0;
      const overallDelta = (learningDelta + collaborationDelta + socialDelta) / 3;
      const accomplishments = data?.accomplishments || {};
      const feedback =
        typeof data?.feedback === 'string' && data.feedback.trim() ? data.feedback.trim() : null;
      const analyzedAt = Date.now();

      return chrome.storage.local.get(['adjustments', 'accomplishmentCounts']).then((stored) => {
        const prevAdjustments = Array.isArray(stored.adjustments) ? stored.adjustments : [];
        const nextAdjustments = [
          ...prevAdjustments,
          { ts: analyzedAt, learningDelta, collaborationDelta, socialDelta },
        ];
        const {
          overall,
          learning,
          collaboration,
          social,
          cleanedAdjustments,
        } = computeScoresFromAdjustments(nextAdjustments, analyzedAt);

        const prevCounts = stored.accomplishmentCounts || {};
        const nextCounts = {
          quizmaster: (prevCounts.quizmaster || 0) + (accomplishments.quizmaster ? 1 : 0),
          collaborator: (prevCounts.collaborator || 0) + (accomplishments.collaborator ? 1 : 0),
          mistakeMechanic: (prevCounts.mistakeMechanic || 0) + (accomplishments.mistakeMechanic ? 1 : 0),
        };

        const write = {
          adjustments: cleanedAdjustments,
          vitality: overall,
          lastDelta: overallDelta,
          lastAnalyzedAt: analyzedAt,
          accomplishmentCounts: nextCounts,
          categoryScores: {
            learning,
            collaboration,
            social,
            overall,
          },
        };

        updateActionIcon(overall);

        // Only overwrite stored feedback when we receive a new one.
        if (feedback) {
          write.latestFeedback = feedback;
          write.latestFeedbackAt = analyzedAt;
        }

        return chrome.storage.local
          .set(write)
          .then(() =>
            (feedback && _sender?.tab?.id
              ? chrome.tabs.sendMessage(_sender.tab.id, {
                  type: 'SHOW_FEEDBACK_TOAST',
                  feedback,
                })
              : Promise.resolve()
            ).then(() =>
            sendResponse({
              ok: true,
              data: {
                delta: overallDelta,
                vitality: overall,
                analyzedAt,
                accomplishments,
                accomplishmentCounts: nextCounts,
              },
            })
            )
          );
      });
    })
    .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));

  return true; // keep channel open for async sendResponse
});
