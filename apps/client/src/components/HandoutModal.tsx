import { X } from "lucide-react";
import { useVttStore } from "../store";

export function HandoutModal() {
  const { shownHandout, setShownHandout } = useVttStore();
  if (!shownHandout) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={() => setShownHandout(null)}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-amber-500/40 bg-slate-900 p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-amber-200">{shownHandout.title}</h2>
          <button
            type="button"
            onClick={() => setShownHandout(null)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {shownHandout.imageUrl && (
          <img
            src={shownHandout.imageUrl}
            alt={shownHandout.title}
            className="max-h-80 w-full rounded-xl object-contain bg-slate-950"
          />
        )}

        {shownHandout.content && (
          <div className="whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-sm leading-relaxed text-slate-200">
            {shownHandout.content}
          </div>
        )}
      </div>
    </div>
  );
}
