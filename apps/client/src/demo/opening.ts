import type { useVttStore } from "../store";
import { evaluateCombatAction, inferActionCostLabel } from "../lib/tactical";

type State = ReturnType<typeof useVttStore.getState>;
export const isOpening = (s: State) => s.demoMode && s.demoScenario === "opening";

export function openingCommands(s: State, targetId = s.targetTokenId ?? s.hoveredTargetTokenId) {
  const hero = s.tokens.find(t => t.id === s.activeHeroTokenId);
  const actor = s.actors.find(a => a.id === hero?.actorId);
  const target = s.tokens.find(t => t.id === targetId && !t.hidden);
  const encounter = s.encounter;
  const turn = encounter?.active ? encounter.entries[encounter.turnIndex] : null;
  const busy = Boolean(s.pendingActions.attack || s.pendingActions.turn);
  const actions = actor?.stats.actions ?? [];
  const order = actor?.id === "actor_elira"
    ? ["act_sword", "act_mark", "act_bow"]
    : actions.map(a => a.id);
  const slots = Array.from({length: 9}, (_, index) => {
    const action = actions.find(a => a.id === order[index]);
    if (!action) return null;
    const bonus = inferActionCostLabel(action) === "Бонус";
    const check = evaluateCombatAction({ action, heroToken: hero ?? null, targetToken: target ?? null,
      scene: s.activeScene, diagonalRule: s.campaign?.settings.diagonalRule });
    const reason = busy ? "Ожидание ответа" :
      turn && turn.tokenId !== hero?.id ? "Ход другого участника" :
      bonus ? "Метка недоступна в прототипе первого выстрела" :
      s.demoActionUsed ? "Действие потрачено" :
      target && !check.available ? "Вне дальности · " + action.range : null;
    return {action, reason, key: index + 1};
  });
  const active = slots.find(slot => slot && slot.action.id === (s.selectedActionId ?? actions[0]?.id));
  return {hero, actor, target, turn, busy, slots, active};
}

export function useOpeningSlot(s: State, key: number, targetId = s.targetTokenId ?? s.hoveredTargetTokenId) {
  if (!isOpening(s) || s.openActorId || s.shownHandout) return;
  const {slots, actor, target} = openingCommands(s, targetId);
  const slot = slots[key - 1];
  if (!slot || !actor || slot.reason) return;
  if (!target) {
    s.setSelectedActionId(s.selectedActionId === slot.action.id ? null : slot.action.id);
    return;
  }
  s.setTargetTokenId(target.id);
  s.setSelectedActionId(null);
  void s.attackTarget(actor.id, slot.action.id, target.id);
}
