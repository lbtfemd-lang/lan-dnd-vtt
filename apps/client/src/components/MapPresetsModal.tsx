import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Map as MapIcon, X } from "lucide-react";
import {
  BUILTIN_MAP_PRESETS,
  generatePresetMapCanvas,
  type BuiltinMapPresetMeta,
} from "../lib/starterMap";
import { useVttStore } from "../store";
import { useModalFocus } from "../lib/useModalFocus";

function PresetThumb({ preset }: { preset: BuiltinMapPresetMeta }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const full = generatePresetMapCanvas(preset.id, preset.width, preset.height, preset.defaultGrid);
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(full, 0, 0, el.width, el.height);
  }, [preset]);

  return (
    <canvas
      ref={ref}
      width={360}
      height={240}
      className="h-36 w-full rounded-xl object-cover border border-white/10"
    />
  );
}

interface MapPresetsModalProps {
  open: boolean;
  onClose: () => void;
}

export function MapPresetsModal({ open, onClose }: MapPresetsModalProps) {
  const { createScene, switchScene, upsertWall, showToast } = useVttStore();
  const dialogRef = useModalFocus(open, onClose);

  if (!open) return null;

  const handlePick = async (preset: BuiltinMapPresetMeta) => {
    const created = await createScene(preset.name, null, preset.width, preset.height);
    if (!created) return;
    await switchScene(created.id);
    if (preset.defaultWalls) {
      for (const w of preset.defaultWalls) {
        await upsertWall({
          x1: w.x1,
          y1: w.y1,
          x2: w.x2,
          y2: w.y2,
          kind: w.kind,
          doorState: w.doorState ?? (w.kind === "door" ? "closed" : null),
        });
      }
    }
    showToast("info", `Создана сцена «${preset.name}»`);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Готовые локации"
        tabIndex={-1}
        className="vtt-metal vtt-pop flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg p-6 focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[#a88955]/45 bg-[#201b16] text-[#e6c48b]">
              <MapIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="vtt-serif text-lg font-normal text-[#ffdf8d]">Готовые локации</h2>
              <p className="text-xs text-[#b5a795]">
                Встроенные оффлайн-карты — клик мгновенно создаст сцену
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#b5a795] hover:bg-white/10 hover:text-[#f8eaca]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 overflow-y-auto pr-1">
          {BUILTIN_MAP_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => void handlePick(p)}
              className="group flex flex-col gap-2 rounded-lg border border-[#a88955]/25 bg-[#141218] p-2.5 text-left transition-colors hover:border-[#d6b77f]/70 hover:bg-[#1e1915]"
            >
              <PresetThumb preset={p} />
              <div className="px-1 pb-1">
                <div className="vtt-serif text-sm font-normal text-[#f8eaca] group-hover:text-[#ffdf8d] transition-colors">
                  {p.name}
                </div>
                <div className="mt-0.5 text-xs text-[#b5a795] leading-snug">
                  {p.description}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
