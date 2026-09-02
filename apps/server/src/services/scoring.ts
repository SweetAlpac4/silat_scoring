import { ScoringRuleSet, TechniqueType } from "@prisma/client";

export function calculatePoints(technique: TechniqueType, ruleSet: ScoringRuleSet): number {
  switch (technique) {
    case "PUKULAN":
      return ruleSet.pukulanPoints;
    case "TENDANGAN":
      return ruleSet.tendanganPoints;
    case "JATUHAN":
      return ruleSet.jatuhanPoints;
    case "KUNCIAN":
      return ruleSet.kuncianPoints;
    default:
      throw new Error(`Teknik tidak dikenal: ${technique}`);
  }
}
