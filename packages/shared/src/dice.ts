import { DiceRoll } from "@dice-roller/rpg-dice-roller";
import type { RollData } from "./schemas.js";

/**
 * Evaluates a tabletop dice expression via @dice-roller/rpg-dice-roller.
 * Supports trailing label text, e.g. "1d20+5 Stealth" or "4d6kh3 STR".
 */
export function evaluateDiceRoll(rawInput: string, explicitLabel?: string): RollData {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("Пустая формула броска");
  }

  // Split leading notation token from optional trailing comment
  const firstSpace = trimmed.search(/\s/);
  let formula = trimmed;
  let label = explicitLabel?.trim() || undefined;

  if (firstSpace !== -1) {
    formula = trimmed.slice(0, firstSpace).trim();
    if (!label) {
      label = trimmed.slice(firstSpace + 1).trim() || undefined;
    }
  }

  const roll = new DiceRoll(formula);

  let isCritSuccess = false;
  let isCritFail = false;

  const groups: RollData["groups"] = [];

  for (const part of roll.rolls) {
    if (part && typeof part === "object" && "rolls" in part && Array.isArray(part.rolls)) {
      const sides =
        "sides" in part && typeof part.sides === "number" ? part.sides : null;
      const rolls = part.rolls.map((r: unknown) => {
        const obj = r as {
          value?: number;
          initialValue?: number;
          useInTotal?: boolean;
          modifierFlags?: string;
        };
        const value = typeof obj.initialValue === "number" ? obj.initialValue : (obj.value ?? 0);
        const discarded = obj.useInTotal === false;

        if (!discarded && sides === 20) {
          if (value === 20) isCritSuccess = true;
          if (value === 1) isCritFail = true;
        }

        return {
          value,
          sides,
          discarded,
          modifierFlags: obj.modifierFlags || undefined,
        };
      });

      groups.push({
        notation: "notation" in part && typeof part.notation === "string" ? part.notation : formula,
        rolls,
      });
    }
  }

  return {
    formula: roll.notation,
    total: roll.total,
    output: roll.output,
    label,
    isCritSuccess,
    isCritFail,
    groups,
  };
}
