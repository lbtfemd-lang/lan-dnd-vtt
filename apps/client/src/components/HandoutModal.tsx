import { X } from "lucide-react";
import { useVttStore } from "../store";
import { useModalFocus } from "../lib/useModalFocus";

export function HandoutModal() {
  const { shownHandout, setShownHandout } = useVttStore();
  const dialogRef = useModalFocus(Boolean(shownHandout), () => setShownHandout(null));

  if (!shownHandout) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
      onClick={() => setShownHandout(null)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={shownHandout.title}
        tabIndex={-1}
        className="vtt-metal vtt-pop w-full max-w-xl rounded-md p-6 space-y-4 focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#856a41] pb-3">
          <h2 className="vtt-serif text-xl font-normal text-[#efd29a]">{shownHandout.title}</h2>
          <button
            type="button"
            onClick={() => setShownHandout(null)}
            className="rounded p-1 text-[#e5c789] hover:bg-white/10"
            aria-label="Закрыть раздатку"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {shownHandout.imageUrl && (
          <img
            src={shownHandout.imageUrl}
            alt={shownHandout.title}
            className="max-h-80 w-full rounded border border-[#695037] object-contain bg-[#100d12]"
          />
        )}

        {shownHandout.content && (
          <div className="whitespace-pre-wrap rounded border border-[#695037] bg-[#100d12] p-4 text-sm leading-relaxed text-[#f8eaca]">
            {shownHandout.content}
          </div>
        )}
      </div>
    </div>
  );
}
