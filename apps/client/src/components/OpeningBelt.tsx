import { Backpack, BookOpen, Check, ChevronRight, Crosshair, Footprints, Shield, Sparkles, Sword, Users } from "lucide-react";
import { effectiveAc } from "@vtt/shared";
import { useVttStore } from "../store";
import { openingCommands, useOpeningSlot } from "../demo/opening";
import { formatSceneDistance, formatSceneNumber } from "../lib/tactical";
import "./opening.css";

export function OpeningBelt() {
  const state = useVttStore();
  const {hero, actor, target, turn, slots, busy} = openingCommands(state);
  const scene = state.activeScene;
  if (!hero || !actor || !scene) return null;
  const speed = actor.stats.speed;
  const remaining = Math.max(0, speed - hero.moveUsedCells * scene.cellDistance);
  const ownTurn = turn?.tokenId === hero.id;
  const spent = state.demoActionUsed;
  const party = state.tokens.filter(t => t.controlledByUserIds.includes(state.me!.id));
  const aiming = state.selectedActionId && !target;

  return <>
    {!state.rightPanelOpen && target && (
      <aside className="opening-target" aria-label="Цель">
        {target.imageUrl && <img src={target.imageUrl} alt="" />}
        <div><strong>{target.name}</strong>
          <div>{target.healthStatus === "critical" ? "Тяжело ранен" : "Ранен"} · Противник</div>
        </div>
      </aside>
    )}
    <section className="opening-belt" aria-label="Команды героя">
      <div className="opening-hero">
        {hero.imageUrl && <img src={hero.imageUrl} alt="" />}
        <strong>{hero.name}</strong>
        <span><Shield size={15}/> КД {effectiveAc(actor.stats)}</span>
      </div>
      <div className="opening-center">
        <div className="opening-resources">
          {turn ? <>
            <span className={spent ? "spent" : ""}>{!spent && <Check size={15}/>} Действие {spent ? "0" : "1"}</span>
            <span>Бонус 1</span><span>Реакция 1</span>
            <span><Footprints size={15}/> Осталось {formatSceneNumber(remaining, scene)} из {formatSceneDistance(speed, scene)}</span>
          </> : <>
            <span>{aiming ? "Выберите цель · Esc для отмены" : "Исследование"}</span>
            <span><Footprints size={15}/> Скорость {formatSceneDistance(speed, scene)}</span>
          </>}
        </div>
        <div className="opening-slots">
          {slots.map((slot, i) => {
            if (!slot) return <span key={i} aria-label="Свободно"><kbd>{i+1}</kbd></span>;
            const {action, reason, key} = slot;
            const Icon = action.id === "act_bow" ? Crosshair : action.id === "act_mark" ? Sparkles : Sword;
            const label = action.name + " · " + key + (reason ? " · " + reason : "");
            return <button key={i} aria-label={label} aria-disabled={!!reason}
              aria-pressed={state.selectedActionId === action.id || (!!target && !state.selectedActionId && actor.stats.actions[0]?.id === action.id && !reason)}
              onClick={() => useOpeningSlot(useVttStore.getState(), key)}>
              <kbd>{key}</kbd><Icon size={24}/><span role="tooltip">{label}</span>
            </button>;
          })}
        </div>
      </div>
      <div className="opening-shortcuts">
        <button title="Лист героя · C" aria-label="Лист героя · C" onClick={() => state.setOpenActorId(actor.id,"main")}><BookOpen size={17}/> C</button>
        <button title="Рюкзак · B" aria-label="Рюкзак · B" onClick={() => state.setOpenActorId(actor.id,"inventory")}><Backpack size={17}/> B</button>
      </div>
      {turn ? <button className="opening-end" disabled={!ownTurn || busy} onClick={() => void state.nextTurn()}>
        {ownTurn ? <><ChevronRight size={20}/>Конец хода</> : <>Ход<br/>{turn.name}</>}
      </button> : <div className="opening-party"><Users size={20}/>Отряд · {party.length}</div>}
    </section>
  </>;
}
