import teamsMeta from "../data/teams/meta.js";

const characterNamesById = {
  ...(teamsMeta.characterNamesById || {})
};

let teamModuleLoaders = null;
try {
  // Vite statically transforms import.meta.glob at build time into a map of
  // lazy chunk loaders (/assets/<id>-<hash>.js). In raw Node ESM tests,
  // import.meta.glob is undefined and the catch block leaves it null.
  teamModuleLoaders = import.meta.glob(["../data/teams/*.js", "!../data/teams/meta.js"]);
} catch {
  teamModuleLoaders = null;
}

let approvedTeamsPromise = null;
const characterSquadsCache = new Map();

async function getApprovedTeamsData() {
  if (!approvedTeamsPromise) {
    approvedTeamsPromise = import("../data/approvedTeams.json")
      .then((mod) => mod.default || mod)
      .catch(() => ({}));
  }
  return approvedTeamsPromise;
}

async function loadRawCharacterTeams(charId) {
  const cleanId = String(charId || "").trim();
  if (!cleanId) return [];
  const key = `../data/teams/${cleanId}.js`;
  if (teamModuleLoaders && typeof teamModuleLoaders[key] === "function") {
    try {
      const mod = await teamModuleLoaders[key]();
      return Array.isArray(mod?.default) ? mod.default : Array.isArray(mod) ? mod : [];
    } catch {
      return [];
    }
  }
  if (!teamModuleLoaders) {
    try {
      const relPath = ["..", "data", "teams", `${cleanId}.js`].join("/");
      const mod = await import(/* @vite-ignore */ relPath);
      return Array.isArray(mod?.default) ? mod.default : Array.isArray(mod) ? mod : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizeName(value) {
  return String(value || "").normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function satisfiesTeamRequirements(squad) {
  const teammates = squad.teammates || [];
  return (squad.requirements || []).every((requirement) => {
    if (requirement.type === "direct-heal") {
      return teammates.some((teammate) => (teammate.combatTags || []).includes("direct-heal"));
    }
    return true;
  });
}

export const SUPPORT_DEFAULT_STATS = {
  "1313": { atk: 3100, def: 1400, hp: 12000, cr: 5, cd: 170, be: 0 },
  "1309": { atk: 4000, def: 1600, hp: 13000, cr: 5, cd: 130, be: 0 },
  "1512": { atk: 4000, def: 1600, hp: 13000, cr: 5, cd: 130, be: 0 },
  "1306": { atk: 3200, def: 1400, hp: 12000, cr: 5, cd: 160, be: 0 },
  "1501": { atk: 2600, def: 1400, hp: 12000, cr: 10, cd: 150, be: 0 },
  "1303": { atk: 2900, def: 1600, hp: 13000, cr: 5, cd: 100, be: 180 },
  "1304": { atk: 1500, def: 4000, hp: 14000, cr: 5, cd: 100, be: 0 },
  "1513": { atk: 3200, def: 1400, hp: 12000, cr: 80, cd: 160, be: 0 },
  "1208": { atk: 1000, def: 1800, hp: 16800, cr: 5, cd: 100, be: 0 },
  "1225": { atk: 2700, def: 1200, hp: 12000, cr: 5, cd: 100, be: 280 },
  "1403": { atk: 3000, def: 1400, hp: 14000, cr: 5, cd: 130, be: 0 },
  "1217": { atk: 2900, def: 1400, hp: 13000, cr: 5, cd: 100, be: 0 },
  "1101": { atk: 2400, def: 1400, hp: 12000, cr: 5, cd: 160, be: 0 },
  "1202": { atk: 2600, def: 1200, hp: 12000, cr: 5, cd: 100, be: 0 },
  "1106": { atk: 2000, def: 1200, hp: 12000, cr: 5, cd: 100, be: 0, ehr: 67 },
  "1006": { atk: 2800, def: 1200, hp: 12000, cr: 10, cd: 100, be: 100, ehr: 96 },
  "1506": { atk: 3400, def: 1400, hp: 12000, cr: 100, cd: 180, be: 0 },
  "1218": { atk: 2500, def: 1200, hp: 12000, cr: 5, cd: 100, be: 0, ehr: 120 },
  "8005": { atk: 2600, def: 1200, hp: 12000, cr: 5, cd: 100, be: 220 },
  "8006": { atk: 2600, def: 1200, hp: 12000, cr: 5, cd: 100, be: 220 },
  "8007": { atk: 2800, def: 1400, hp: 12000, cr: 60, cd: 130, be: 0 },
  "1314": { atk: 1800, def: 1200, hp: 12000, cr: 5, cd: 100, be: 150 },
  "1222": { atk: 2600, def: 1200, hp: 12000, cr: 5, cd: 100, be: 160 },
  "1508": { atk: 2800, def: 1200, hp: 12000, cr: 60, cd: 140, be: 0 },
  "1414": { atk: 3000, def: 1200, hp: 12000, cr: 50, cd: 120, be: 0 },
  "1301": { atk: 2200, def: 1200, hp: 12000, cr: 5, cd: 100, be: 150 },
  "1312": { atk: 2800, def: 1100, hp: 11000, cr: 70, cd: 140, be: 0 },
  "1004": { atk: 2600, def: 1200, hp: 12000, cr: 60, cd: 120, be: 0 },
  "1307": { atk: 3000, def: 1200, hp: 12000, cr: 10, cd: 100, be: 0, ehr: 120 },
  "1409": { atk: 2000, def: 1400, hp: 16000, cr: 5, cd: 100, be: 0 }
};

const DEFAULT_CRIT_SQUAD = [
  { id: "1306", nameRu: "Искорка", nameEn: "Sparkle", roleRu: "Поддержка", roleEn: "Support" },
  { id: "1309", nameRu: "Зарянка", nameEn: "Robin", roleRu: "Поддержка", roleEn: "Support" },
  { id: "1304", nameRu: "Авантюрин", nameEn: "Aventurine", roleRu: "Выживание", roleEn: "Sustain" }
];

export function getFallbackSquads(charId) {
  return [{
    id: `squad_${String(charId || "default")}_default`,
    nameRu: "Рекомендуемый состав отряда",
    nameEn: "Recommended Baseline Squad",
    teammates: DEFAULT_CRIT_SQUAD,
    sourceType: "matrix-telemetry"
  }];
}

/**
 * Lazily loads and builds the prioritized squad list for a single character ID.
 * Keeps the 1.6 MB telemetry monolith completely out of the initial bundle.
 */
export async function loadCharacterSquads(charId) {
  const cleanId = String(charId || "").trim();
  if (!cleanId) return getFallbackSquads(cleanId);
  if (characterSquadsCache.has(cleanId)) return characterSquadsCache.get(cleanId);

  const [approvedTeams, statSquads] = await Promise.all([
    getApprovedTeamsData(),
    loadRawCharacterTeams(cleanId)
  ]);

  const mergedNames = {
    ...characterNamesById,
    ...(approvedTeams.characterNamesById || {})
  };
  const charExcluded = approvedTeams.excludedByCharacter?.[cleanId] || [];
  const list = [];

  // 1. Approved teams (if explicitly defined)
  const appSquads = (approvedTeams.teamsByCharacter?.[cleanId] || []).filter((squad) =>
    satisfiesTeamRequirements(squad)
    && !(squad.teammates || []).some((teammate) => charExcluded.includes(String(teammate.id || "")))
  );
  list.push(...appSquads);

  // 2. Converted teams from per-character lazy telemetry chunk
  for (let idx = 0; idx < statSquads.length; idx++) {
    const sq = statSquads[idx];
    const teammateIds = (sq.characterIds || []).filter((id) => String(id) !== cleanId);
    if (teammateIds.length === 0) continue;
    if (teammateIds.some((id) => charExcluded.includes(String(id)))) continue;

    const teammates = teammateIds.map((tmId) => {
      const meta = mergedNames[String(tmId)] || {};
      return {
        id: String(tmId),
        nameRu: meta.ru || `Персонаж ${tmId}`,
        nameEn: meta.en || `Character ${tmId}`,
        roleRu: "Поддержка",
        roleEn: "Support"
      };
    });

    list.push({
      id: sq.id || `squad_${cleanId}_${idx + 1}`,
      nameRu: sq.nameRu || `Состав отряда #${idx + 1}`,
      nameEn: sq.nameEn || `Squad #${idx + 1}`,
      teammates,
      sourceType: sq.sourceType || "matrix-telemetry"
    });
  }

  // 3. Fallback baseline if no squads found
  if (list.length === 0) {
    list.push(...getFallbackSquads(cleanId));
  }

  // Prioritize squads with highest synergy buffers
  list.sort((a, b) => {
    const buffScoreA = (a.teammates || []).reduce((c, tm) => c + (SUPPORT_DEFAULT_STATS[String(tm.id || "")] ? 1 : 0), 0);
    const buffScoreB = (b.teammates || []).reduce((c, tm) => c + (SUPPORT_DEFAULT_STATS[String(tm.id || "")] ? 1 : 0), 0);
    return buffScoreB - buffScoreA;
  });

  characterSquadsCache.set(cleanId, list);
  return list;
}

export const TEAM_STATISTICS_SOURCES = teamsMeta.sources || [];

export function rankSquadsByShowcase(squads, showcaseCharacters = []) {
  const roster = Array.isArray(showcaseCharacters) ? showcaseCharacters : [];
  if (!Array.isArray(squads) || squads.length < 2) return squads || [];

  return squads
    .slice()
    .map((squad, sourceOrder) => {
      const rosterMatches = (squad.teammates || []).reduce((count, teammate) => {
        const hasChar = roster.some((c) => String(c.id || "") === String(teammate.id || ""));
        return hasChar ? count + 1 : count;
      }, 0);
      const buffMatches = (squad.teammates || []).reduce((count, teammate) => {
        return count + (SUPPORT_DEFAULT_STATS[String(teammate.id || "")] ? 1 : 0);
      }, 0);
      return { squad, rosterMatches, buffMatches, sourceOrder };
    })
    .sort((a, b) => b.rosterMatches - a.rosterMatches || b.buffMatches - a.buffMatches || a.sourceOrder - b.sourceOrder)
    .map(({ squad }) => squad);
}

export function computeSupportBuffs(rec, stats = {}) {
  const id = String(rec.id || "");
  const buffs = { ...(rec.buffValues || {}) };
  const tag = `${rec.nameRu || ""} ${rec.nameEn || ""}`.toLowerCase();
  const num = (v) => (typeof v === "number" ? v : 0);
  let descRu = null;
  let descEn = null;

  if (id === "1313" || tag.includes("воскресенье") || tag.includes("sunday")) {
    const cd = num(stats.cd) || 170;
    const cdGrant = parseFloat((12 + cd * 0.30).toFixed(1));
    buffs.cdGrant = Math.max(num(buffs.cdGrant), cdGrant);
    buffs.dmgBoost = Math.max(num(buffs.dmgBoost), 30);
    buffs.crGrant = Math.max(num(buffs.crGrant), 20);
    descRu = `100% Продвижение, +${cdGrant}% КУ (12% + 30% от ${cd.toFixed(0)}% КУ), +30% Урон (+50% саммонам), +20% КШ`;
    descEn = `100% Target Advance, +${cdGrant}% Crit DMG (12% + 30% of ${cd.toFixed(0)}% CD), +30% DMG (+50% summons), +20% CRIT Rate`;
  } else if (id === "1309" || id === "1512" || tag.includes("зарянка") || tag.includes("robin")) {
    const atk = num(stats.atk) || 4000;
    const atkGrant = Math.round(atk * 0.228 + 200);
    buffs.atkGrant = Math.max(num(buffs.atkGrant), atkGrant);
    buffs.dmgBoost = Math.max(num(buffs.dmgBoost), 50);
    buffs.cdGrant = Math.max(num(buffs.cdGrant), 20);
    buffs.fuaCd = Math.max(num(buffs.fuaCd), 25);
    descRu = `100% Продвижение отряда, +${atkGrant} ATK, +50% Урон, +20% КУ (+25% КУ бонус-атак)`;
    descEn = `100% Team Advance, +${atkGrant} ATK, +50% DMG, +20% Crit DMG (+25% FUA Crit DMG)`;
  } else if (id === "1306" || id === "1501" || tag.includes("искорка") || tag.includes("sparkle") || tag.includes("спаркси")) {
    const cd = num(stats.cd) || 160;
    const cdGrant = parseFloat((45 + cd * 0.24).toFixed(1));
    buffs.cdGrant = Math.max(num(buffs.cdGrant), cdGrant);
    buffs.dmgBoost = Math.max(num(buffs.dmgBoost), 48);
    buffs.atkPercent = Math.max(num(buffs.atkPercent), 15);
    descRu = `+50% Продвижение, +${cdGrant}% КУ, +48% Урон, +15% ATK`;
    descEn = `+50% Advance, +${cdGrant}% Crit DMG, +48% DMG, +15% ATK`;
  } else if (id === "1303" || tag.includes("жуань") || tag.includes("ruan")) {
    const rmBe = num(stats.be) || 180;
    const a6Dmg = Math.min(36, Math.max(0, Math.floor((rmBe - 120) / 10) * 6));
    const rmDmgBoost = 32 + a6Dmg;
    buffs.dmgBoost = Math.max(num(buffs.dmgBoost), rmDmgBoost);
    buffs.resPen = Math.max(num(buffs.resPen), 25);
    buffs.breakEff = Math.max(num(buffs.breakEff), 50);
    buffs.beBoost = Math.max(num(buffs.beBoost), 20);
    descRu = `+${rmDmgBoost}% Урон (от ${rmBe.toFixed(0)}% ЭП), +25% All-Type RES PEN, +20% ЭП, +50% Эффективность пробития`;
    descEn = `+${rmDmgBoost}% DMG (from ${rmBe.toFixed(0)}% BE), +25% All-Type RES PEN, +20% BE, +50% Break Efficiency`;
  } else if (id === "1106" || tag.includes("пела") || tag.includes("pela")) {
    buffs.defShred = Math.max(num(buffs.defShred), 40);
    descRu = `-40% Защита врагов (сверхспособность ур. 10, E0)`;
    descEn = `-40% Enemy DEF Shred (Ultimate Lv.10, E0)`;
  } else if (id === "1006" || id === "1506" || tag.includes("волк") || tag.includes("wolf")) {
    buffs.defShred = Math.max(num(buffs.defShred), 53);
    buffs.resPen = Math.max(num(buffs.resPen), 13);
    descRu = `-53% Защита (ульт 45% + баг 8%), +13% All-Type RES Shred`;
    descEn = `-53% DEF Shred (Ult 45% + Bug 8%), +13% All-Type RES Shred`;
  } else if (id === "1218" || tag.includes("цзяоцю") || tag.includes("jiaoqiu")) {
    buffs.allVuln = Math.max(num(buffs.allVuln), 35);
    buffs.ultVuln = Math.max(num(buffs.ultVuln), 15);
    descRu = `+35% Общая уязвимость (5 стаков), +15% Уязвимость к сверхспособностям`;
    descEn = `+35% All-Type Vulnerability (5 stacks), +15% Ultimate DMG Vulnerability`;
  } else if (id === "1202" || tag.includes("тиньюнь") || tag.includes("tingyun")) {
    buffs.atkPercent = Math.max(num(buffs.atkPercent), 50);
    buffs.dmgBoost = Math.max(num(buffs.dmgBoost), 50);
    descRu = `+50% ATK (навык), +50% Урон (ульт), +50 энергии цели`;
    descEn = `+50% ATK (Skill), +50% DMG (Ult), +50 Energy Grant`;
  } else if (id === "1101" || tag.includes("броня") || tag.includes("bronya")) {
    const cd = num(stats.cd) || 160;
    const cdGrant = parseFloat((20 + cd * 0.16).toFixed(1));
    buffs.dmgBoost = Math.max(num(buffs.dmgBoost), 66);
    buffs.cdGrant = Math.max(num(buffs.cdGrant), cdGrant);
    buffs.atkPercent = Math.max(num(buffs.atkPercent), 55);
    descRu = `100% Продвижение, +66% Урон, +${cdGrant}% КУ (20% + 16% от ${cd.toFixed(0)}% КУ), +55% ATK`;
    descEn = `100% Advance, +66% DMG, +${cdGrant}% Crit DMG (20% + 16% of ${cd.toFixed(0)}% CD), +55% ATK`;
  } else if (id === "1304" || tag.includes("авантюрин") || tag.includes("aventurine")) {
    buffs.critVuln = Math.max(num(buffs.critVuln), 15);
    descRu = `+15% Крит-уязвимость врагов (ульт), +50% Сопротивление эффектам отряда`;
    descEn = `+15% Crit DMG Vulnerability (Ult), +50% Team Effect RES`;
  } else if (id === "1208" || tag.includes("фу сюань") || tag.includes("fu xuan")) {
    buffs.crGrant = Math.max(num(buffs.crGrant), 12);
    descRu = `+12% КШ отряду (E0), распределение урона матрицы`;
    descEn = `+12% CRIT Rate to team (E0), Matrix DMG Mitigation`;
  } else if (id === "1217" || tag.includes("хохо") || tag.includes("huohuo")) {
    buffs.atkPercent = Math.max(num(buffs.atkPercent), 40);
    descRu = `+40% ATK, +20% энергии отряду, непрерывное рассеивание дебаффов`;
    descEn = `+40% ATK, +20% Team Energy, Continuous Cleanse`;
  } else if (id === "8005" || id === "8006" || tag.includes("первопроходец (гармония)") || tag.includes("trailblazer (harmony)")) {
    const hmcBe = num(stats.be) || 220;
    const beShare = Math.round(30 + hmcBe * 0.15);
    buffs.beBoost = Math.max(num(buffs.beBoost), beShare);
    buffs.superBreakFactor = Math.max(num(buffs.superBreakFactor), 1.4);
    descRu = `Суперпробитие отряда (120–160%), +${beShare}% ЭП (ульт 30% + E4 15% от ${hmcBe.toFixed(0)}% ЭП)`;
    descEn = `Team Super Break (120–160%), +${beShare}% BE (Ult 30% + E4 15% of ${hmcBe.toFixed(0)}% BE)`;
  } else if (id === "1225" || tag.includes("фуга") || tag.includes("fugue")) {
    buffs.defShred = Math.max(num(buffs.defShred), 18);
    buffs.beBoost = Math.max(num(buffs.beBoost), 30);
    buffs.superBreakFactor = Math.max(num(buffs.superBreakFactor), 1.0);
    descRu = `-18% DEF Shred (E0), +30% ЭП цели, активация Суперпробития (100%)`;
    descEn = `-18% DEF Shred (E0), +30% Target BE, Super Break Activation (100%)`;
  } else if (id === "1403" || tag.includes("трибби") || tag.includes("tribbie")) {
    buffs.resPen = Math.max(num(buffs.resPen), 24);
    buffs.allVuln = Math.max(num(buffs.allVuln), 30);
    descRu = `+24% All-Type RES PEN (навык), +30% Общая уязвимость врагов (ульт)`;
    descEn = `+24% All-Type RES PEN (Skill), +30% All-Type Vulnerability (Ult)`;
  } else if (id === "1222" || tag.includes("линша") || tag.includes("lingsha")) {
    buffs.breakVuln = Math.max(num(buffs.breakVuln), 25);
    descRu = `+25% Уязвимость к пробитию (E0 ульт), массовое очищение`;
    descEn = `+25% Break DMG Vulnerability (E0 Ult), AoE Cleanse`;
  } else if (id === "1508" || tag.includes("рин") || tag.includes("rin")) {
    buffs.crGrant = Math.max(num(buffs.crGrant), 24);
    buffs.cdGrant = Math.max(num(buffs.cdGrant), 45);
    buffs.dmgBoost = Math.max(num(buffs.dmgBoost), 30);
    buffs.atkPercent = Math.max(num(buffs.atkPercent), 30);
    descRu = `+24% КШ, +45% КУ, +30% Урон, +30% ATK (Гармония)`;
    descEn = `+24% CRIT Rate, +45% Crit DMG, +30% DMG, +30% ATK`;
  } else if (id === "1414") {
    buffs.atkPercent = Math.max(num(buffs.atkPercent), 30);
    buffs.dmgBoost = Math.max(num(buffs.dmgBoost), 35);
    buffs.resPen = Math.max(num(buffs.resPen), 15);
    descRu = `+30% ATK, +35% Урон, +15% RES PEN`;
    descEn = `+30% ATK, +35% DMG, +15% RES PEN`;
  } else if (id === "1301" || tag.includes("галлахер") || tag.includes("gallagher")) {
    buffs.breakVuln = Math.max(num(buffs.breakVuln), 12);
    descRu = `+12% Уязвимость к пробитию (дебафф Бессилие ур. 10)`;
    descEn = `+12% Break DMG Vulnerability (Besotted Lv.10)`;
  } else if (id === "1312" || tag.includes("модзи") || tag.includes("moze")) {
    buffs.fuaVuln = Math.max(num(buffs.fuaVuln), 25);
    descRu = `+25% Уязвимость к бонус-атакам (след A6, E0)`;
    descEn = `+25% Follow-Up DMG Vulnerability (A6 trace, E0)`;
  } else if (id === "1004" || tag.includes("вельт") || tag.includes("welt")) {
    buffs.vuln = Math.max(num(buffs.vuln), 12);
    descRu = `+12% Уязвимость врагов (заключение и дебаффы)`;
    descEn = `+12% Vulnerability (Imprisonment & Slow)`;
  } else if (id === "1307" || tag.includes("лебедь") || tag.includes("swan")) {
    buffs.defShred = Math.max(num(buffs.defShred), 20.8);
    descRu = `-20.8% DEF Shred (навык ур. 10); +25% уязвимость ульты действует только в ход врага (DoT)`;
    descEn = `-20.8% DEF Shred (Skill Lv.10); +25% Ult vulnerability applies during enemy turn (DoT)`;
  }

  return { buffs, descRu, descEn };
}

function readProfileStats(character) {
  const base = Object.fromEntries((character.attributes || []).map((attribute) => [attribute.field, Number(attribute.value) || 0]));
  const additions = Object.fromEntries((character.additions || []).map((addition) => [addition.field, Number(addition.value) || 0]));
  const get = (field) => (base[field] || 0) + (additions[field] || 0);
  return {
    hp: Math.round(get("hp")),
    atk: Math.round(get("atk")),
    def: Math.round(get("def")),
    spd: Number(get("spd").toFixed(1)),
    cr: Number((get("crit_rate") * 100).toFixed(1)),
    cd: Number((get("crit_dmg") * 100).toFixed(1)),
    be: Number(((additions.break_dmg || 0) * 100).toFixed(1)),
    ehr: Number(((additions.effect_hit || 0) * 100).toFixed(1))
  };
}

export function matchSquadWithShowcase(squad, showcaseCharacters = [], lang = "ru") {
  if (!squad || !Array.isArray(squad.teammates)) return [];
  const isRu = lang === "ru";

  return squad.teammates.map((rec) => {
    const matchedChar = (showcaseCharacters || []).find((character) => String(character.id || "") === String(rec.id || ""));
    const canonicalIdentity = characterNamesById[String(rec.id || "")];
    const acceptedNames = [rec.nameEn, rec.nameRu, canonicalIdentity?.en, canonicalIdentity?.ru]
      .map(normalizeName)
      .filter(Boolean);
    const identityMismatch = Boolean(matchedChar?.name)
      && !acceptedNames.includes(normalizeName(matchedChar.name));
    const fallbackName = isRu
      ? rec.nameRu || rec.names?.[0] || "Союзник"
      : rec.nameEn || rec.names?.[1] || rec.names?.[0] || "Teammate";

    const characterName = matchedChar?.name || fallbackName;
    const characterIcon = matchedChar?.avatar?.icon || matchedChar?.icon || rec.icon || (rec.id ? `icon/character/${rec.id}.png` : null);

    const statsForBuffs = matchedChar && !identityMismatch
      ? readProfileStats(matchedChar)
      : (SUPPORT_DEFAULT_STATS[String(rec.id || "")] || { atk: 3000, def: 1400, hp: 12000, cr: 5, cd: 120, be: 100 });

    const computed = computeSupportBuffs(rec, statsForBuffs);
    const dynamicBuffs = identityMismatch ? {} : computed.buffs;
    const isShowcase = Boolean(matchedChar) && !identityMismatch;

    const sourceTagRu = isShowcase
      ? " (статы из витрины)"
      : " (эталонная синергия отряда)";
    const sourceTagEn = isShowcase
      ? " (stats from showcase)"
      : " (squad baseline synergy)";

    return {
      ...rec,
      matchedChar: matchedChar || null,
      identityMismatch,
      characterName,
      characterIcon,
      isEquippedInShowcase: isShowcase,
      realStats: isShowcase ? statsForBuffs : null,
      dynamicBuffs,
      dynamicBuffDescRu: `${computed.descRu || rec.buffDescRu || ""}${sourceTagRu}`,
      dynamicBuffDescEn: `${computed.descEn || rec.buffDescEn || ""}${sourceTagEn}`
    };
  });
}
