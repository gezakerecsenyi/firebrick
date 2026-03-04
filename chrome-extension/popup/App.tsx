
import React, { useEffect, useState } from 'react';
import Character from './components/Character.tsx';
import { AVAILABLE_OUTFITS, Achievement } from './types.ts';

const MedalIcon: React.FC<{ level: 'none' | 'bronze' | 'silver' | 'gold', size?: string }> = ({ level, size = "w-16 h-16" }) => {
  const colors = {
    none: 'grayscale opacity-30',
    bronze: 'drop-shadow-[0_4px_8px_rgba(205,127,50,0.5)]',
    silver: 'drop-shadow-[0_4px_8px_rgba(192,192,192,0.5)]',
    gold: 'drop-shadow-[0_4px_8px_rgba(255,215,0,0.5)]'
  };

  const fill = {
    none: '#d1d5db',
    bronze: '#cd7f32',
    silver: '#c0c0c0',
    gold: '#ffd700'
  };

  return (
    <div className={`relative ${size} flex items-center justify-center transition-all duration-500`}>
      <svg viewBox="0 0 100 100" className={colors[level]}>
        <circle cx="50" cy="50" r="40" fill={fill[level]} stroke="white" strokeWidth="4" />
        <path d="M50 25 L55 40 L75 40 L60 50 L65 70 L50 60 L35 70 L40 50 L25 40 L45 40 Z" fill="white" fillOpacity="0.8" />
        <circle cx="50" cy="50" r="42" fill="none" stroke={fill[level]} strokeWidth="2" strokeDasharray="4 2" />
      </svg>
    </div>
  );
};

const AchievementCard: React.FC<{ achievement: Achievement }> = ({ achievement }) => {
  const getLevel = () => {
    if (achievement.currentValue >= achievement.gold) return 'gold';
    if (achievement.currentValue >= achievement.silver) return 'silver';
    if (achievement.currentValue >= achievement.bronze) return 'bronze';
    return 'none';
  };

  const getNextGoal = () => {
    if (achievement.currentValue < achievement.bronze) return achievement.bronze;
    if (achievement.currentValue < achievement.silver) return achievement.silver;
    if (achievement.currentValue < achievement.gold) return achievement.gold;
    return achievement.gold;
  };

  const level = getLevel();
  const nextGoal = getNextGoal();
  const progress = Math.min(100, (achievement.currentValue / nextGoal) * 100);

  return (
    <div className="bg-white p-4 rounded-2xl border-2 border-gray-100 flex items-center gap-4 mb-3">
      <MedalIcon level={level} />
      <div className="flex-1">
        <h4 className="font-bold text-gray-800 text-sm leading-tight">{achievement.title}</h4>
        <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-2">{achievement.description}</p>
        <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
          <div 
            className={`h-full transition-all duration-1000 ${level === 'gold' ? 'bg-yellow-400' : level === 'silver' ? 'bg-gray-300' : level === 'bronze' ? 'bg-orange-400' : 'bg-blue-400'}`}
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-[10px] font-bold text-gray-400">{achievement.currentValue} {level === 'gold' ? 'MAX' : ''}</span>
          <span className="text-[10px] font-bold text-gray-400">Target: {nextGoal}</span>
        </div>
      </div>
    </div>
  );
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const BASE_VITALITY = 65;

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function computeScoresFromAdjustments(
  adjustments: Array<{ ts: number; learningDelta: number; collaborationDelta: number; socialDelta: number }>,
  now: number
) {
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

function formatDayKey(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'home' | 'store' | 'medals'>('home');
  const [vitality, setVitality] = useState<number>(BASE_VITALITY);
  const [categoryScores, setCategoryScores] = useState<{
    learning: number;
    collaboration: number;
    social: number;
  }>({ learning: BASE_VITALITY, collaboration: BASE_VITALITY, social: BASE_VITALITY });
  const [coins, setCoins] = useState<number>(0);
  const [ownedOutfits, setOwnedOutfits] = useState<string[]>([]);
  const [activeOutfitId, setActiveOutfitId] = useState<string | null>(null);
  const [accomplishmentCounts, setAccomplishmentCounts] = useState<{
    quizmaster: number;
    collaborator: number;
    mistakeMechanic: number;
  }>({ quizmaster: 0, collaborator: 0, mistakeMechanic: 0 });

  const [lastDelta, setLastDelta] = useState<number | null>(null);
  const [lastAnalyzedAt, setLastAnalyzedAt] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>("Scores sync automatically when you talk to the AI.");

  useEffect(() => {
    const saved = localStorage.getItem('starfish_buddy_v3');
    if (saved) {
      try {
        const data = JSON.parse(saved);
        setOwnedOutfits(data.ownedOutfits ?? []);
        setActiveOutfitId(data.activeOutfitId ?? null);
      } catch (e) { console.error("Restore state failed", e); }
    }
  }, []);

  useEffect(() => {
    const hasStorage =
      typeof chrome !== 'undefined' && !!chrome.storage?.local && typeof chrome.storage.local.get === 'function';

    if (!hasStorage) return;

    const now = Date.now();

    chrome.storage.local.get(
      [
        'adjustments',
        'vitality',
        'lastDelta',
        'lastAnalyzedAt',
        'accomplishmentCounts',
        'categoryScores',
        'coins',
        'lastCoinBonusDay',
        'latestFeedback',
        'latestFeedbackAt',
      ],
      (data) => {
        let vitalityFromStorage: number;
        if (typeof data.vitality === 'number') {
          vitalityFromStorage = clamp(data.vitality, 0, 100);
        } else {
          const scores = computeScoresFromAdjustments(data.adjustments || [], now);
          vitalityFromStorage = scores.overall;
          setCategoryScores({
            learning: scores.learning,
            collaboration: scores.collaboration,
            social: scores.social,
          });
        }

        setVitality(vitalityFromStorage);
        if (typeof data.lastDelta === 'number') setLastDelta(data.lastDelta);
        if (typeof data.lastAnalyzedAt === 'number') setLastAnalyzedAt(data.lastAnalyzedAt);

        const counts = data.accomplishmentCounts || {};
        setAccomplishmentCounts({
          quizmaster: counts.quizmaster || 0,
          collaborator: counts.collaborator || 0,
          mistakeMechanic: counts.mistakeMechanic || 0,
        });

        if (data.categoryScores) {
          const cs = data.categoryScores as any;
          setCategoryScores({
            learning: typeof cs.learning === 'number' ? cs.learning : BASE_VITALITY,
            collaboration: typeof cs.collaboration === 'number' ? cs.collaboration : BASE_VITALITY,
            social: typeof cs.social === 'number' ? cs.social : BASE_VITALITY,
          });
        }

        const storedCoins = typeof data.coins === 'number' ? data.coins : 0;
        setCoins(storedCoins);

        if (typeof data.latestFeedback === 'string' && data.latestFeedback.trim()) {
          setFeedback(data.latestFeedback.trim());
        }

        // Daily coin bonus (applied at most once per day).
        const todayKey = formatDayKey(new Date());
        const lastBonusDay = typeof data.lastCoinBonusDay === 'string' ? data.lastCoinBonusDay : null;
        if (lastBonusDay !== todayKey) {
          const bonus = vitalityFromStorage >= 90 ? 2 : vitalityFromStorage >= 75 ? 1 : 0;
          if (bonus > 0) {
            const nextCoins = storedCoins + bonus;
            setCoins(nextCoins);
            setFeedback(`Daily bonus: +${bonus} coin${bonus === 1 ? '' : 's'}.`);
            chrome.storage.local.set({ coins: nextCoins, lastCoinBonusDay: todayKey });
          } else {
            chrome.storage.local.set({ lastCoinBonusDay: todayKey });
          }
        }
      }
    );

    // Keep the popup UI in sync with background updates.
    const listener = (changes: { [key: string]: chrome.storage.StorageChange }, areaName: string) => {
      if (areaName !== 'local') return;
      if (typeof changes.vitality?.newValue === 'number') setVitality(clamp(changes.vitality.newValue as number, 0, 100));
      if (typeof changes.lastDelta?.newValue === 'number') setLastDelta(changes.lastDelta.newValue as number);
      if (typeof changes.lastAnalyzedAt?.newValue === 'number') setLastAnalyzedAt(changes.lastAnalyzedAt.newValue as number);
      if (typeof changes.latestFeedback?.newValue === 'string' && (changes.latestFeedback.newValue as string).trim()) {
        setFeedback((changes.latestFeedback.newValue as string).trim());
      }
      if (changes.accomplishmentCounts?.newValue) {
        const c = changes.accomplishmentCounts.newValue as any;
        setAccomplishmentCounts({
          quizmaster: c?.quizmaster || 0,
          collaborator: c?.collaborator || 0,
          mistakeMechanic: c?.mistakeMechanic || 0,
        });
      }
      if (changes.categoryScores?.newValue) {
        const cs = changes.categoryScores.newValue as any;
        setCategoryScores({
          learning: typeof cs?.learning === 'number' ? cs.learning : BASE_VITALITY,
          collaboration: typeof cs?.collaboration === 'number' ? cs.collaboration : BASE_VITALITY,
          social: typeof cs?.social === 'number' ? cs.social : BASE_VITALITY,
        });
      }
      if (typeof changes.coins?.newValue === 'number') setCoins(changes.coins.newValue as number);
    };

    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  useEffect(() => {
    const state = { ownedOutfits, activeOutfitId };
    localStorage.setItem('starfish_buddy_v3', JSON.stringify(state));
  }, [ownedOutfits, activeOutfitId]);

  const achievements: Achievement[] = [
    { id: 'quizmaster', title: 'Quizmaster', description: 'Ask the AI for quiz questions', bronze: 10, silver: 25, gold: 50, currentValue: accomplishmentCounts.quizmaster },
    { id: 'collaborator', title: 'Collaborator', description: 'Ask the AI to correct/approve your own summary', bronze: 5, silver: 10, gold: 15, currentValue: accomplishmentCounts.collaborator },
    { id: 'mistakeMechanic', title: 'Mistake mechanic', description: 'Correct an AI hallucination and get it to concede', bronze: 3, silver: 5, gold: 15, currentValue: accomplishmentCounts.mistakeMechanic },
  ];

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white">
      {/* Header */}
      <div className="p-4 bg-white border-b border-gray-100 flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <div className="flex flex-col">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest leading-none">VITALITY</span>
          <div className="w-24 h-2.5 bg-gray-100 rounded-full mt-1 overflow-hidden">
            <div 
              className={`h-full transition-all duration-1000 ${vitality > 50 ? 'bg-[#58cc02]' : (vitality > 20 ? 'bg-[#ffc800]' : 'bg-[#ff4b4b]')}`}
              style={{ width: `${vitality}%` }}
            />
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-yellow-50 px-2 py-1 rounded-full border border-yellow-100">
             <span className="text-sm">🪙</span>
             <span className="font-bold text-yellow-700 text-sm">{coins}</span>
          </div>
        </div>
      </div>

      {/* Main Area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-0">
        {activeTab === 'home' && (
          <div className="flex flex-col pb-24">
            <Character health={vitality} activeOutfitId={activeOutfitId} />

            <div className="px-6 mb-4">
              <div className="bg-white p-4 rounded-2xl border-2 border-gray-100 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Vitality</div>
                    <div className="text-2xl font-black text-gray-800">{Math.round(vitality)}</div>
                    <div className="mt-1 text-[10px] font-bold text-gray-400">
                      Last change:{' '}
                      {lastDelta === null
                        ? '—'
                        : (lastDelta > 0 ? `+${Math.round(lastDelta)}` : `${Math.round(lastDelta)}`)}
                    </div>
                  </div>
                  <div className="text-[10px] text-gray-400 font-bold text-right">
                    {lastAnalyzedAt ? new Date(lastAnalyzedAt).toLocaleString() : ''}
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-gray-500 font-medium">
                  This updates automatically when you submit a prompt on the page.
                </p>
              </div>
            </div>
            
            <div className="px-6 mb-4">
              <div className="bg-gray-50 p-4 rounded-2xl relative border-2 border-gray-100">
                <div className="absolute -top-2 left-10 w-4 h-4 bg-gray-50 border-t-2 border-l-2 border-gray-100 transform rotate-45"></div>
                <p className="text-gray-600 text-center italic font-medium">"{feedback}"</p>
              </div>
            </div>

            {/* 3-column category score breakdown */}
            <div className="px-6 grid grid-cols-3 gap-3 mb-6">
              <div className="bg-blue-50 p-3 rounded-2xl border border-blue-100 text-center shadow-sm">
                <div className="text-blue-600 font-bold text-xl">{Math.round(categoryScores.social)}</div>
                <div className="text-[8px] font-bold text-blue-400 uppercase tracking-wider">Social</div>
              </div>
              <div className="bg-purple-50 p-3 rounded-2xl border border-purple-100 text-center shadow-sm">
                <div className="text-purple-600 font-bold text-xl">{Math.round(categoryScores.learning)}</div>
                <div className="text-[8px] font-bold text-purple-400 uppercase tracking-wider">Learning</div>
              </div>
              <div className="bg-pink-50 p-3 rounded-2xl border border-pink-100 text-center shadow-sm">
                <div className="text-pink-600 font-bold text-xl">{Math.round(categoryScores.collaboration)}</div>
                <div className="text-[8px] font-bold text-pink-400 uppercase tracking-wider">Collaboration</div>
              </div>
            </div>

            <div className="px-6 flex flex-col gap-3 mb-6">
              <button 
                onClick={() => setActiveTab('medals')} 
                className="w-full py-3 bg-white border-2 border-[#B22222] text-[#B22222] font-bold rounded-2xl text-sm flex items-center justify-center gap-2"
              >
                <span>🏆</span> View My Medals
              </button>
            </div>
          </div>
        )}

        {activeTab === 'medals' && (
          <div className="p-6 pb-24">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <span className="text-2xl">🏆</span> Achievements
            </h2>
            <div className="space-y-4">
              {achievements.map(ach => (
                <AchievementCard key={ach.id} achievement={ach} />
              ))}
            </div>
            <p className="mt-6 text-[10px] text-gray-400 text-center font-bold uppercase tracking-widest">
              Medals update automatically as you talk to AI.
            </p>
          </div>
        )}

        {activeTab === 'store' && (
          <div className="p-6 pb-24">
            <h2 className="text-xl font-bold mb-4">Store</h2>
            <div className="grid grid-cols-2 gap-4">
              {AVAILABLE_OUTFITS.map(outfit => {
                const isOwned = ownedOutfits.includes(outfit.id);
                const isActive = activeOutfitId === outfit.id;
                return (
                  <div key={outfit.id} className={`p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-2 ${isActive ? 'border-[#B22222] bg-red-50' : 'border-gray-50'}`}>
                    <span className="text-3xl mb-1">{outfit.id === 'sunglasses' ? '🕶️' : outfit.id === 'partyhat' ? '🥳' : outfit.id === 'bowtie' ? '🎀' : outfit.id === 'crown' ? '👑' : '🧐'}</span>
                    <span className="text-xs font-bold text-center">{outfit.name}</span>
                    {isOwned ? (
                      <button onClick={() => setActiveOutfitId(isActive ? null : outfit.id)} className={`w-full py-2 rounded-xl text-xs font-bold ${isActive ? 'bg-[#B22222] text-white' : 'bg-gray-100'}`}>
                        {isActive ? 'UNEQUIP' : 'WEAR'}
                      </button>
                    ) : (
                      <button onClick={() => { if(coins >= outfit.price) { setCoins(c => c - outfit.price); setOwnedOutfits(o => [...o, outfit.id]); } }} disabled={coins < outfit.price} className={`w-full py-2 rounded-xl text-xs font-bold ${coins >= outfit.price ? 'bg-yellow-400 text-white shadow-sm' : 'bg-gray-100 text-gray-300'}`}>
                        🪙 {outfit.price}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer Nav & Input */}
      <div className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-100">
        <div className="flex border-t border-gray-50 h-16">
          <button onClick={() => setActiveTab('home')} className={`flex-1 flex flex-col items-center justify-center gap-1 transition-colors ${activeTab === 'home' ? 'text-[#B22222]' : 'text-gray-300 hover:text-gray-500'}`}>
            <span className="text-xl">🏠</span>
            <span className="text-[10px] font-bold">HOME</span>
          </button>
          <button onClick={() => setActiveTab('medals')} className={`flex-1 flex flex-col items-center justify-center gap-1 transition-colors ${activeTab === 'medals' ? 'text-[#B22222]' : 'text-gray-300 hover:text-gray-500'}`}>
            <span className="text-xl">🏆</span>
            <span className="text-[10px] font-bold">MEDALS</span>
          </button>
          <button onClick={() => setActiveTab('store')} className={`flex-1 flex flex-col items-center justify-center gap-1 transition-colors ${activeTab === 'store' ? 'text-[#B22222]' : 'text-gray-300 hover:text-gray-500'}`}>
            <span className="text-xl">🛒</span>
            <span className="text-[10px] font-bold">STORE</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default App;
