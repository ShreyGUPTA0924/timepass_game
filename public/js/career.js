// Persistent Career Stats, Achievements, and Unlockable Badges.
const CAREER_STORE = 'karthero-career-v1';

export const ACHIEVEMENTS = [
  { id: 'first_win', name: 'Checkered Flag', desc: 'Win any Race (Solo or Online)', icon: '🏁', reward: 'Gold Trim Badge' },
  { id: 'cup_champ', name: 'Grand Prix Legend', desc: 'Finish 1st overall in a 4-Race Cup', icon: '🏆', reward: 'Champion Crown' },
  { id: 'time_ghost', name: 'Ghost Chaser', desc: 'Set a Time Trial record on any track', icon: '👻', reward: 'Holo Cyan Flair' },
  { id: 'spear_master', name: 'Spear Juggernaut', desc: 'Score 5+ Ramming KOs in Arena', icon: '🔱', reward: 'Steel Crusher Title' },
  { id: 'crown_ruler', name: 'Crown Sovereign', desc: 'Win a Crown Hunt Arena match', icon: '👑', reward: 'Royal Emblem' },
  { id: 'last_standing', name: 'Iron Survivor', desc: 'Win a Last Standing Elimination match', icon: '🛡️', reward: 'Survivor Shield' },
  { id: 'arena_king', name: 'Arena Warlord', desc: 'Reach 20 total Battle Arena KOs', icon: '💀', reward: 'Warlord Badge' },
];

function emptyCareer() {
  return {
    races: 0,
    wins: 0,
    cupsWon: 0,
    timeTrials: 0,
    arenaMatches: 0,
    arenaWins: 0,
    kos: 0,
    ramKos: 0,
    damageDealt: 0,
    crownWins: 0,
    survivalWins: 0,
    unlocked: [],
  };
}

export function loadCareer() {
  try {
    const raw = JSON.parse(localStorage.getItem(CAREER_STORE) ?? '{}');
    return { ...emptyCareer(), ...raw, unlocked: Array.isArray(raw.unlocked) ? raw.unlocked : [] };
  } catch {
    return emptyCareer();
  }
}

export function saveCareer(c) {
  try {
    localStorage.setItem(CAREER_STORE, JSON.stringify(c));
  } catch {
    // Ignore storage error.
  }
}

export function recordMatchOutcome({ isArena, won, cupWon = false, timeTrial = false, arenaRule = 'deathmatch', kills = 0, ramKills = 0, damage = 0 }) {
  const c = loadCareer();
  if (isArena) {
    c.arenaMatches++;
    if (won) c.arenaWins++;
    if (won && arenaRule === 'crown') c.crownWins++;
    if (won && arenaRule === 'elimination') c.survivalWins++;
    c.kos += kills;
    c.ramKos += ramKills;
    c.damageDealt += Math.round(damage);
  } else if (timeTrial) {
    c.timeTrials++;
  } else {
    c.races++;
    if (won) c.wins++;
    if (cupWon) c.cupsWon++;
  }

  const checks = {
    first_win: c.wins >= 1,
    cup_champ: c.cupsWon >= 1,
    time_ghost: c.timeTrials >= 1,
    spear_master: c.ramKos >= 5,
    crown_ruler: c.crownWins >= 1,
    last_standing: c.survivalWins >= 1,
    arena_king: c.kos >= 20,
  };

  const newlyUnlocked = [];
  for (const ach of ACHIEVEMENTS) {
    if (checks[ach.id] && !c.unlocked.includes(ach.id)) {
      c.unlocked.push(ach.id);
      newlyUnlocked.push(ach);
    }
  }
  saveCareer(c);
  return { career: c, newlyUnlocked };
}
