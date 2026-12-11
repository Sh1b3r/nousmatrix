import assert from "node:assert/strict";
import { runFullTeamRotationSimulation } from "../src/utils/rotationSimulation.js";
import { runCombatSimulation } from "../src/utils/simulation.js";
import { computeSupportBuffs } from "../src/utils/teamSynergy.js";
import { calculateMarginalDamageWeights } from "../src/utils/marginalDamage.js";

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}\n  ${err.message}`);
    process.exitCode = 1;
  }
}

const baseEnemy = [{
  id: "boss-1",
  name: "Test Boss",
  level: 95,
  resistancePercent: 20,
  isBroken: false,
  weaknesses: ["Fire", "Quantum", "Wind"]
}];

// 1. ERR field (`err`) in energy cycle check
test("ERR (mainStats.err) closes Hyacine energy cycle at 19.4%", () => {
  const char = { id: "1409", name: "Hyacine", element: { id: "Wind" }, level: 80 };
  const noErr = runFullTeamRotationSimulation(char, { hp: 8000, atk: 1500, cr: 5, cd: 150, spd: 205, err: 0, dmg_boost: 0 }, {}, [], "en", { enemies: baseEnemy });
  const withErr = runFullTeamRotationSimulation(char, { hp: 8000, atk: 1500, cr: 5, cd: 150, spd: 205, err: 19.4, dmg_boost: 0 }, {}, [], "en", { enemies: baseEnemy });
  assert.ok(noErr.calculationWarnings.some((w) => /energy cycle does not close/i.test(w)), "Expected energy warning at 0% ERR");
  assert.ok(!withErr.calculationWarnings.some((w) => /energy cycle does not close/i.test(w)), "Expected energy cycle to close at 19.4% ERR");
});

// 2. critVuln additive consistency between crit mode and expected mode at 100% CR
test("critVuln is additive in crit mode and matches expected mode at 100% CR", () => {
  const char = { id: "1102", name: "Seele", element: { id: "Quantum" }, level: 80 };
  const stats = { atk: 3000, hp: 3000, cr: 100, cd: 200, spd: 130, dmg_boost: 0 };
  const aven = [{ id: "1304", nameEn: "Aventurine", dynamicBuffs: { critVuln: 15 } }];
  const noBuff = runFullTeamRotationSimulation(char, stats, {}, [], "en", { enemies: baseEnemy, damageMode: "crit" });
  const critMode = runFullTeamRotationSimulation(char, stats, {}, aven, "en", { enemies: baseEnemy, damageMode: "crit" });
  const expectedMode = runFullTeamRotationSimulation(char, stats, {}, aven, "en", { enemies: baseEnemy, damageMode: "expected" });
  assert.equal(critMode.rotationTotalDamage, expectedMode.rotationTotalDamage, "100% CR crit mode must equal expected mode");
  const ratio = critMode.rotationTotalDamage / noBuff.rotationTotalDamage;
  assert.ok(Math.abs(ratio - 3.15 / 3.0) < 0.002, `Expected ratio ~1.05 (3.15/3.0), got ${ratio.toFixed(4)}`);
});

// 3. Jiaoqiu ultVuln applies ONLY to Ultimates, not Skills
test("Jiaoqiu ultVuln (+15%) applies only to Ult, while allVuln (+35%) applies to all hits", () => {
  const char = { id: "1102", name: "Seele", element: { id: "Quantum" }, level: 80 };
  const stats = { atk: 3000, hp: 3000, cr: 100, cd: 150, spd: 130, dmg_boost: 0 };
  const jqBuffs = computeSupportBuffs({ id: "1218", nameEn: "Jiaoqiu" }, {}).buffs;
  assert.equal(jqBuffs.allVuln, 35);
  assert.equal(jqBuffs.ultVuln, 15);
  assert.equal(jqBuffs.vuln, undefined);
  const base = runFullTeamRotationSimulation(char, stats, {}, [], "en", { enemies: baseEnemy });
  const withJq = runFullTeamRotationSimulation(char, stats, {}, [{ id: "1218", nameEn: "Jiaoqiu", dynamicBuffs: jqBuffs }], "en", { enemies: baseEnemy });
  const baseSkill = base.steps.find((s) => s.isDamageAction && /Skill/i.test(s.actionNameEn));
  const jqSkill = withJq.steps.find((s) => s.isDamageAction && /Skill/i.test(s.actionNameEn));
  const baseUlt = base.steps.find((s) => s.isDamageAction && /Ult|Butterfly/i.test(s.actionNameEn));
  const jqUlt = withJq.steps.find((s) => s.isDamageAction && /Ult|Butterfly/i.test(s.actionNameEn));
  assert.ok(Math.abs(jqSkill.damage / baseSkill.damage - 1.35) < 0.005, `Skill ratio should be 1.35, got ${(jqSkill.damage / baseSkill.damage).toFixed(4)}`);
  assert.ok(Math.abs(jqUlt.damage / baseUlt.damage - 1.50) < 0.005, `Ult ratio should be 1.50, got ${(jqUlt.damage / baseUlt.damage).toFixed(4)}`);
});

// 4. Robin fuaCd and Moze fuaVuln apply only to FUA hits
test("Robin fuaCd and Moze fuaVuln scope strictly to FUA instances", () => {
  const char = { id: "1015", name: "Archer", element: { id: "Quantum" }, level: 80 };
  const stats = { atk: 3000, hp: 3000, cr: 100, cd: 150, spd: 130, dmg_boost: 0 };
  const base = runFullTeamRotationSimulation(char, stats, {}, [], "en", { enemies: baseEnemy });
  const withMoze = runFullTeamRotationSimulation(char, stats, {}, [{ id: "1312", nameEn: "Moze", dynamicBuffs: { fuaVuln: 25 } }], "en", { enemies: baseEnemy });
  const baseFua = base.steps.find((s) => s.isDamageAction && /FUA|Follow/i.test(s.actionNameEn));
  const mozeFua = withMoze.steps.find((s) => s.isDamageAction && /FUA|Follow/i.test(s.actionNameEn));
  const baseUlt = base.steps.find((s) => s.isDamageAction && /Ult|Unlimited/i.test(s.actionNameEn));
  const mozeUlt = withMoze.steps.find((s) => s.isDamageAction && /Ult|Unlimited/i.test(s.actionNameEn));
  assert.ok(Math.abs(mozeFua.damage / baseFua.damage - 1.25) < 0.005, `FUA ratio should be 1.25, got ${(mozeFua.damage / baseFua.damage).toFixed(4)}`);
  assert.equal(mozeUlt.damage, baseUlt.damage, "Ult must not receive fuaVuln");
});

// 5. Team beBoost flows into Firefly beScale and Super Break
test("Team beBoost flows into Firefly Super Break threshold & damage", () => {
  const char = { id: "1310", name: "Firefly", element: { id: "Fire" }, level: 80 };
  const brokenEnemy = [{ ...baseEnemy[0], isBroken: true }];
  // 110% base BE + 25% A2 = 135% (<150% solo), + 20% Ruan Mei = 155% (>=150% triggers Super Break!)
  const stats = { atk: 1800, hp: 3000, cr: 5, cd: 50, spd: 150, be: 110, dmg_boost: 0 };
  const solo = runFullTeamRotationSimulation(char, stats, {}, [], "en", { enemies: brokenEnemy, superBreakProcs: 3 });
  const withRm = runFullTeamRotationSimulation(char, stats, {}, [{ id: "1303", nameEn: "Ruan Mei", dynamicBuffs: { beBoost: 20 } }], "en", { enemies: brokenEnemy, superBreakProcs: 3 });
  assert.ok(solo.calculationWarnings.some((w) => /below the 150% threshold/i.test(w)), "Solo 135% BE should not trigger Super Break");
  assert.ok(!withRm.calculationWarnings.some((w) => /below the 150% threshold/i.test(w)), "With +20% team BE (155%), Super Break should trigger");
  assert.ok(withRm.rotationTotalDamage > solo.rotationTotalDamage, "Team BE should increase Firefly total damage");
});

// 6. Pela (1106) vs Lynx (1110) and E0 Lv.10 support accuracy
test("Support buffs match E0 Lv.10 kits and Lynx (1110) has no Pela DEF shred", () => {
  assert.equal(computeSupportBuffs({ id: "1110", nameEn: "Lynx" }, {}).buffs.defShred, undefined);
  assert.equal(computeSupportBuffs({ id: "1106", nameEn: "Pela" }, {}).buffs.defShred, 40);

  const sunday = computeSupportBuffs({ id: "1313", nameEn: "Sunday" }, { cd: 200 }).buffs;
  assert.equal(sunday.cdGrant, 72); // 12 + 200 * 0.30
  assert.equal(sunday.dmgBoost, 30);
  assert.equal(sunday.crGrant, 20);

  const tribbie = computeSupportBuffs({ id: "1403", nameEn: "Tribbie" }, {}).buffs;
  assert.equal(tribbie.resPen, 24);
  assert.equal(tribbie.allVuln, 30);

  const rmLow = computeSupportBuffs({ id: "1303", nameEn: "Ruan Mei" }, { be: 150 }).buffs;
  const rmMax = computeSupportBuffs({ id: "1303", nameEn: "Ruan Mei" }, { be: 180 }).buffs;
  assert.equal(rmLow.dmgBoost, 50); // 32 + 18
  assert.equal(rmMax.dmgBoost, 68); // 32 + 36

  const fugue = computeSupportBuffs({ id: "1225", nameEn: "Fugue" }, {}).buffs;
  assert.equal(fugue.defShred, 18);
  assert.equal(fugue.beBoost, 30);
  assert.equal(fugue.breakEff, undefined);

  const fx = computeSupportBuffs({ id: "1208", nameEn: "Fu Xuan" }, {}).buffs;
  assert.equal(fx.crGrant, 12);
  assert.equal(fx.cdGrant, undefined);

  const lingsha = computeSupportBuffs({ id: "1222", nameEn: "Lingsha" }, {}).buffs;
  assert.equal(lingsha.breakVuln, 25);
  assert.equal(lingsha.breakEff, undefined);

  const bronya = computeSupportBuffs({ id: "1101", nameEn: "Bronya" }, { cd: 200 }).buffs;
  assert.equal(bronya.cdGrant, 52); // 20 + 200 * 0.16
});

// 7. Solo simulation.js uses kit-verified rotations and feeds accurate marginalDamage weights
test("Solo simulation.js uses kit-verified rotations for DPS & marginalDamage", () => {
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
  assert.ok(weights && weights.weights.hpPercent > 0, "Castorice must have positive hpPercent weight");
  assert.equal(weights.weights.atkPercent, 0, "Castorice must have 0 atkPercent weight");
});

// 8. Signature Light Cone battle effects apply in kitRotationSupported
test("Castorice Sig (23040) 30% DEF Ignore & Firefly Sig (23025) +24% Break Vuln apply", () => {
  const casBase = { id: "1407", name: "Castorice", element: { id: "Quantum" }, level: 80 };
  const casSig = { ...casBase, light_cone: { id: "23040", rank: 1 } };
  const casStats = { hp: 9000, atk: 1200, cr: 100, cd: 200, spd: 95, dmg_boost: 38.8 };
  const simNoLc = runFullTeamRotationSimulation(casBase, casStats, {}, [], "en", { enemies: baseEnemy });
  const simSig = runFullTeamRotationSimulation(casSig, casStats, {}, [], "en", { enemies: baseEnemy });
  assert.ok(simSig.rotationTotalDamage > simNoLc.rotationTotalDamage * 1.15, "Castorice S1 30% DEF Ignore should boost damage >15%");

  const ffBase = { id: "1310", name: "Firefly", element: { id: "Fire" }, level: 80 };
  const ffSig = { ...ffBase, light_cone: { id: "23025", rank: 1 } };
  const brokenEnemy = [{ ...baseEnemy[0], isBroken: true }];
  const ffStats = { atk: 2400, hp: 3000, cr: 5, cd: 50, spd: 150, be: 250, dmg_boost: 0 };
  const sbNoLc = runFullTeamRotationSimulation(ffBase, ffStats, {}, [], "en", { enemies: brokenEnemy, superBreakProcs: 3 });
  const sbSig = runFullTeamRotationSimulation(ffSig, ffStats, {}, [], "en", { enemies: brokenEnemy, superBreakProcs: 3 });
  const sbStepNoLc = sbNoLc.steps.find((s) => /Super Break/i.test(s.actionNameEn));
  const sbStepSig = sbSig.steps.find((s) => /Super Break/i.test(s.actionNameEn));
  assert.ok(Math.abs(sbStepSig.damage / sbStepNoLc.damage - 1.24) < 0.01, `Firefly S1 should boost Super Break by 1.24x, got ${(sbStepSig.damage / sbStepNoLc.damage).toFixed(3)}`);
});

// 9. Team Super Break works for any character with HMC / Fugue and stacks additively
test("Team Super Break triggers for Boothill with HMC + Fugue stacking", () => {
  const boothill = { id: "1315", name: "Boothill", element: { id: "Physical" }, level: 80 };
  const brokenEnemy = [{ ...baseEnemy[0], isBroken: true }];
  const stats = { atk: 2000, hp: 3000, cr: 50, cd: 100, spd: 150, be: 250, dmg_boost: 0 };
  const hmc = { id: "8005", nameEn: "Trailblazer (Harmony)", dynamicBuffs: computeSupportBuffs({ id: "8005" }, { be: 200 }).buffs };
  const fugue = { id: "1225", nameEn: "Fugue", dynamicBuffs: computeSupportBuffs({ id: "1225" }, {}).buffs };
  const withHmc = runFullTeamRotationSimulation(boothill, stats, {}, [hmc], "en", { enemies: brokenEnemy, superBreakProcs: 2 });
  const withBoth = runFullTeamRotationSimulation(boothill, stats, {}, [hmc, fugue], "en", { enemies: brokenEnemy, superBreakProcs: 2 });
  const sbHmc = withHmc.steps.find((s) => /Team Super Break/i.test(s.actionNameEn));
  const sbBoth = withBoth.steps.find((s) => /Team Super Break/i.test(s.actionNameEn));
  assert.ok(sbHmc && sbHmc.damage > 0, "Expected Team Super Break step with HMC");
  assert.ok(sbBoth && sbBoth.damage > sbHmc.damage * 1.5, "HMC + Fugue Super Break should stack additively");
});

console.log(`\n${passed} accuracy regression tests passed.`);
