import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  calculateBreakBaseDamage,
  calculateBreakInstantDamage,
  calculateCritHitMultiplier,
  calculateDefenseMultiplier,
  calculateExpectedCritMultiplier,
  calculateResistanceMultiplier,
  calculateToughnessMultiplier
} from "../src/utils/damageFormula.js";
import { runFullTeamRotationSimulation } from "../src/utils/rotationSimulation.js";
import { runCombatSimulation } from "../src/utils/simulation.js";
import { computeSupportBuffs, loadCharacterSquads } from "../src/utils/teamSynergy.js";
import { calculateMarginalDamageWeights } from "../src/utils/marginalDamage.js";
import { getRelicRollQuality, getSubstatRollQuality } from "../src/utils/relicRolls.js";

const BOSS_TARGET = [{
  id: "boss-1",
  name: "MoC Boss",
  level: 95,
  resistancePercent: 20,
  maxToughness: 120,
  maxHp: 1500000,
  isBroken: false,
  weaknesses: ["Fire", "Quantum", "Wind", "Physical"]
}];

const BROKEN_BOSS = [{ ...BOSS_TARGET[0], isBroken: true }];

describe("damageFormula.js — core HSR math", () => {
  it("computes DEF multiplier with shred, ignore, and 100% cap", () => {
    const base = calculateDefenseMultiplier(80, 95, 0, 0);
    assert.ok(Math.abs(base - 100 / 215) < 1e-9);

    const shredded = calculateDefenseMultiplier(80, 95, 40, 30);
    assert.ok(Math.abs(shredded - 100 / (100 + 115 * 0.3)) < 1e-9);

    // Over-100% combined shred + ignore caps at 0 effective defense (multiplier = 1.0)
    const capped = calculateDefenseMultiplier(80, 95, 70, 50);
    assert.equal(capped, 1);
  });

  it("computes RES multiplier linearly below zero and respects [-100%, +90%] caps", () => {
    assert.ok(Math.abs(calculateResistanceMultiplier(0.2, 0) - 0.8) < 1e-9);
    assert.ok(Math.abs(calculateResistanceMultiplier(0.2, 25) - 1.05) < 1e-9);
    assert.ok(Math.abs(calculateResistanceMultiplier(0.95, 0) - 0.1) < 1e-9);
    assert.ok(Math.abs(calculateResistanceMultiplier(0, 150) - 2.0) < 1e-9);
  });

  it("computes Toughness multiplier for intact vs broken targets", () => {
    assert.equal(calculateToughnessMultiplier(false), 0.9);
    assert.equal(calculateToughnessMultiplier(true), 1);
  });

  it("computes Break base damage for exact levels and interpolates intermediate levels", () => {
    assert.equal(calculateBreakBaseDamage(80), 3767.5533);
    assert.equal(calculateBreakBaseDamage(70), 2659.6406);
    assert.equal(calculateBreakBaseDamage(75), 3239.9758);
    const lv77 = calculateBreakBaseDamage(77);
    assert.ok(lv77 > 3239.9758 && lv77 < 3767.5533);
  });

  it("computes Weakness Break instant damage and rejects invalid inputs", () => {
    const fireBreak = calculateBreakInstantDamage({
      attackerLevel: 80,
      maxToughness: 120,
      element: "Fire",
      breakEffectPercent: 200,
      defenseMultiplier: 0.5,
      resistanceMultiplier: 1
    });
    const expected = Math.round(3767.5533 * (0.5 + 120 / 40) * 2.0 * 3.0 * 0.5);
    assert.equal(fireBreak, expected);
    assert.equal(calculateBreakInstantDamage({ maxToughness: 0, element: "Fire" }), null);
    assert.equal(calculateBreakInstantDamage({ maxToughness: 120, element: "Unknown" }), null);
  });

  it("keeps crit hit multiplier consistent with expected crit multiplier at 100% CR", () => {
    assert.ok(Math.abs(calculateCritHitMultiplier(200, 15) - 3.15) < 1e-9);
    assert.ok(Math.abs(calculateExpectedCritMultiplier(100, 200, 15) - 3.15) < 1e-9);
    assert.ok(Math.abs(calculateExpectedCritMultiplier(50, 200, 15) - (1 + 0.5 * 2.15)) < 1e-9);
  });
});

describe("rotationSimulation.js — rotations, buffs, Light Cones, Super Break", () => {
  it("uses mainStats.err for energy cycle closure (Hyacine 1409)", () => {
    const hyacine = { id: "1409", name: "Hyacine", element: { id: "Wind" }, level: 80 };
    const noErr = runFullTeamRotationSimulation(hyacine, { hp: 8000, atk: 1500, cr: 5, cd: 150, spd: 205, err: 0, dmg_boost: 0 }, {}, [], "en", { enemies: BOSS_TARGET });
    const withErr = runFullTeamRotationSimulation(hyacine, { hp: 8000, atk: 1500, cr: 5, cd: 150, spd: 205, err: 19.4, dmg_boost: 0 }, {}, [], "en", { enemies: BOSS_TARGET });
    assert.ok(noErr.calculationWarnings.some((w) => /energy cycle does not close/i.test(w)));
    assert.ok(!withErr.calculationWarnings.some((w) => /energy cycle does not close/i.test(w)));
  });

  it("matches crit mode and expected mode identically at 100% CR with critVuln", () => {
    const seele = { id: "1102", name: "Seele", element: { id: "Quantum" }, level: 80 };
    const stats = { atk: 3000, hp: 3000, cr: 100, cd: 200, spd: 130, dmg_boost: 0 };
    const aven = [{ id: "1304", nameEn: "Aventurine", dynamicBuffs: { critVuln: 15 } }];
    const crit = runFullTeamRotationSimulation(seele, stats, {}, aven, "en", { enemies: BOSS_TARGET, damageMode: "crit" });
    const exp = runFullTeamRotationSimulation(seele, stats, {}, aven, "en", { enemies: BOSS_TARGET, damageMode: "expected" });
    assert.equal(crit.rotationTotalDamage, exp.rotationTotalDamage);
  });

  it("scopes Jiaoqiu ultVuln strictly to Ultimates and Moze fuaVuln strictly to FUAs", () => {
    const seele = { id: "1102", name: "Seele", element: { id: "Quantum" }, level: 80 };
    const stats = { atk: 3000, hp: 3000, cr: 100, cd: 150, spd: 130, dmg_boost: 0 };
    const jq = [{ id: "1218", nameEn: "Jiaoqiu", dynamicBuffs: computeSupportBuffs({ id: "1218" }, {}).buffs }];
    const base = runFullTeamRotationSimulation(seele, stats, {}, [], "en", { enemies: BOSS_TARGET });
    const withJq = runFullTeamRotationSimulation(seele, stats, {}, jq, "en", { enemies: BOSS_TARGET });
    const baseSkill = base.steps.find((s) => s.isDamageAction && /Skill/i.test(s.actionNameEn));
    const jqSkill = withJq.steps.find((s) => s.isDamageAction && /Skill/i.test(s.actionNameEn));
    const baseUlt = base.steps.find((s) => s.isDamageAction && /Ult|Butterfly/i.test(s.actionNameEn));
    const jqUlt = withJq.steps.find((s) => s.isDamageAction && /Ult|Butterfly/i.test(s.actionNameEn));
    assert.ok(Math.abs(jqSkill.damage / baseSkill.damage - 1.35) < 0.005);
    assert.ok(Math.abs(jqUlt.damage / baseUlt.damage - 1.50) < 0.005);

    const archer = { id: "1015", name: "Archer", element: { id: "Quantum" }, level: 80 };
    const moze = [{ id: "1312", nameEn: "Moze", dynamicBuffs: computeSupportBuffs({ id: "1312" }, {}).buffs }];
    const aBase = runFullTeamRotationSimulation(archer, stats, {}, [], "en", { enemies: BOSS_TARGET });
    const aMoze = runFullTeamRotationSimulation(archer, stats, {}, moze, "en", { enemies: BOSS_TARGET });
    const fuaBase = aBase.steps.find((s) => s.isDamageAction && /FUA|Follow/i.test(s.actionNameEn));
    const fuaMoze = aMoze.steps.find((s) => s.isDamageAction && /FUA|Follow/i.test(s.actionNameEn));
    const ultBase = aBase.steps.find((s) => s.isDamageAction && /Ult|Unlimited/i.test(s.actionNameEn));
    const ultMoze = aMoze.steps.find((s) => s.isDamageAction && /Ult|Unlimited/i.test(s.actionNameEn));
    assert.ok(Math.abs(fuaMoze.damage / fuaBase.damage - 1.25) < 0.005);
    assert.equal(ultMoze.damage, ultBase.damage);
  });

  it("applies signature Light Cone battle passives (Castorice 23040, Firefly 23025, Feixiao 23031)", () => {
    const cas = { id: "1407", name: "Castorice", element: { id: "Quantum" }, level: 80 };
    const casSig = { ...cas, light_cone: { id: "23040", rank: 1 } };
    const casStats = { hp: 9000, atk: 1200, cr: 100, cd: 200, spd: 95, dmg_boost: 38.8 };
    const casBase = runFullTeamRotationSimulation(cas, casStats, {}, [], "en", { enemies: BOSS_TARGET });
    const casWithLc = runFullTeamRotationSimulation(casSig, casStats, {}, [], "en", { enemies: BOSS_TARGET });
    assert.ok(casWithLc.rotationTotalDamage > casBase.rotationTotalDamage * 1.15);

    const ff = { id: "1310", name: "Firefly", element: { id: "Fire" }, level: 80 };
    const ffSig = { ...ff, light_cone: { id: "23025", rank: 1 } };
    const ffStats = { atk: 2400, hp: 3000, cr: 5, cd: 50, spd: 150, be: 250, dmg_boost: 0 };
    const sbBase = runFullTeamRotationSimulation(ff, ffStats, {}, [], "en", { enemies: BROKEN_BOSS, superBreakProcs: 3 });
    const sbSig = runFullTeamRotationSimulation(ffSig, ffStats, {}, [], "en", { enemies: BROKEN_BOSS, superBreakProcs: 3 });
    const stepBase = sbBase.steps.find((s) => /Super Break/i.test(s.actionNameEn));
    const stepSig = sbSig.steps.find((s) => /Super Break/i.test(s.actionNameEn));
    assert.ok(Math.abs(stepSig.damage / stepBase.damage - 1.24) < 0.01);
  });

  it("supports Team Super Break with additive HMC + Fugue stacking and broken-target gate", () => {
    const boothill = { id: "1315", name: "Boothill", element: { id: "Physical" }, level: 80 };
    const stats = { atk: 2000, hp: 3000, cr: 50, cd: 100, spd: 150, be: 250, dmg_boost: 0 };
    const hmc = { id: "8005", nameEn: "Trailblazer (Harmony)", dynamicBuffs: computeSupportBuffs({ id: "8005" }, { be: 200 }).buffs };
    const fugue = { id: "1225", nameEn: "Fugue", dynamicBuffs: computeSupportBuffs({ id: "1225" }, {}).buffs };

    const unbroken = runFullTeamRotationSimulation(boothill, stats, {}, [hmc], "en", { enemies: BOSS_TARGET, superBreakProcs: 2 });
    assert.ok(unbroken.calculationWarnings.some((w) => /Weakness-Broken/i.test(w)));

    const withHmc = runFullTeamRotationSimulation(boothill, stats, {}, [hmc], "en", { enemies: BROKEN_BOSS, superBreakProcs: 2 });
    const withBoth = runFullTeamRotationSimulation(boothill, stats, {}, [hmc, fugue], "en", { enemies: BROKEN_BOSS, superBreakProcs: 2 });
    const sbHmc = withHmc.steps.find((s) => /Team Super Break/i.test(s.actionNameEn));
    const sbBoth = withBoth.steps.find((s) => /Team Super Break/i.test(s.actionNameEn));
    assert.ok(sbHmc && sbHmc.damage > 0);
    assert.ok(sbBoth && sbBoth.damage > sbHmc.damage * 1.5);
  });

  it("scales Pure Fiction AoE hits to 5 targets", () => {
    const castorice = { id: "1407", name: "Castorice", element: { id: "Quantum" }, level: 80 };
    const stats = { hp: 9000, atk: 1200, cr: 80, cd: 200, spd: 95, dmg_boost: 38.8 };
    const moc = runFullTeamRotationSimulation(castorice, stats, {}, [], "en", { enemyMode: "moc" });
    const pf = runFullTeamRotationSimulation(castorice, stats, {}, [], "en", { enemyMode: "pf" });
    assert.equal(pf.targetCount, 5);
    assert.ok(pf.rotationTotalDamage > moc.rotationTotalDamage);
  });
});

describe("teamSynergy.js — lazy loading & E0 Lv.10 support accuracy", () => {
  it("lazily loads per-character squads and caches them", async () => {
    const squads = await loadCharacterSquads("1407");
    assert.ok(Array.isArray(squads) && squads.length > 0);
    const cached = await loadCharacterSquads("1407");
    assert.strictEqual(squads, cached);
  });

  it("computes accurate E0 Lv.10 buffs without ID mix-ups or E1 leaks", () => {
    assert.equal(computeSupportBuffs({ id: "1110", nameEn: "Lynx" }, {}).buffs.defShred, undefined);
    assert.equal(computeSupportBuffs({ id: "1106", nameEn: "Pela" }, {}).buffs.defShred, 40);
    assert.equal(computeSupportBuffs({ id: "1313", nameEn: "Sunday" }, { cd: 200 }).buffs.cdGrant, 72);
    assert.equal(computeSupportBuffs({ id: "1403", nameEn: "Tribbie" }, {}).buffs.resPen, 24);
    assert.equal(computeSupportBuffs({ id: "1403", nameEn: "Tribbie" }, {}).buffs.allVuln, 30);
    assert.equal(computeSupportBuffs({ id: "1303", nameEn: "Ruan Mei" }, { be: 150 }).buffs.dmgBoost, 50);
    assert.equal(computeSupportBuffs({ id: "1225", nameEn: "Fugue" }, {}).buffs.defShred, 18);
    assert.equal(computeSupportBuffs({ id: "1208", nameEn: "Fu Xuan" }, {}).buffs.cdGrant, undefined);
    assert.equal(computeSupportBuffs({ id: "1222", nameEn: "Lingsha" }, {}).buffs.breakEff, undefined);
  });
});

describe("simulation.js, marginalDamage.js & relicRolls.js", () => {
  it("runs kit-verified solo simulation and computes HP vs ATK marginal weights accurately", () => {
    const castorice = {
      id: "1407",
      name: "Castorice",
      element: { id: "Quantum" },
      level: 80,
      attributes: [{ field: "hp", value: 1629 }, { field: "atk", value: 523 }]
    };
    const stats = { hp: 9000, atk: 1200, def: 900, cr: 70, cd: 200, spd: 95, dmg_boost: 38.8 };
    const sim = runCombatSimulation(castorice, stats, "HP_CRIT_DPS", "en");
    assert.equal(sim.calculationPrecision, "kit-rotation-estimate");
    assert.ok(sim.personalDpa > 0 && sim.personalDpc > sim.personalDpa);

    const weights = calculateMarginalDamageWeights(castorice, stats, "HP_CRIT_DPS", "en");
    assert.ok(weights && weights.weights.hpPercent > 0);
    assert.equal(weights.weights.atkPercent, 0);
  });

  it("scores 5-star substat roll quality accurately (80% low to 100% high)", () => {
    const highRoll = getSubstatRollQuality({ field: "crit_dmg", value: 0.0648 * 4, count: 4 });
    const lowRoll = getSubstatRollQuality({ field: "crit_dmg", value: 0.05184 * 4, count: 4 });
    assert.ok(Math.abs(highRoll.percent - 100) < 0.01);
    assert.ok(Math.abs(lowRoll.percent - 80) < 0.01);

    const relicQuality = getRelicRollQuality([{
      sub_affix: [
        { field: "crit_dmg", value: 0.0648 * 4, count: 4 },
        { field: "crit_rate", value: 0.02592 * 1, count: 1 }
      ]
    }]);
    assert.equal(relicQuality.rolls, 5);
    assert.ok(relicQuality.percent > 90 && relicQuality.percent < 100);
  });
});
