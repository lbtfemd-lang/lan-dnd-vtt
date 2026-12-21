import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, X } from "lucide-react";

interface InviteModalProps {
  open: boolean;
  onClose: () => void;
}

export function InviteModal({ open, onClose }: InviteModalProps) {
  const [urls, setUrls] = useState<string[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    fetch("/api/health")
      .then((r) => r.json())
      .then((data: { lanUrls?: string[] }) => {
        const list = data.lanUrls && data.lanUrls.length > 0 ? data.lanUrls : [window.location.origin];
        setUrls(list);
        // Prefer standard private LAN IP (192.168.x.x) first
        const preferred = list.find((u) => u.includes("192.168.")) ?? list[0]!;
        setSelected(preferred);
      })
      .catch(() => {
        setUrls([window.location.origin]);
        setSelected(window.location.origin);
      });
  }, [open]);

  if (!open) return null;

  const copy = async (text: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedUrl(text);
      window.setTimeout(() => setCopiedUrl(null), 1500);
    } catch {
      // ignore
    }
  };

  const targetUrl = selected || urls[0] || window.location.origin;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="vtt-glass vtt-pop w-full max-w-sm rounded-3xl p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-50">Пригласить в LAN</h2>
            <p className="text-[11px] text-slate-400">Отсканируйте QR или скопируйте ссылку</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl bg-white p-5 shadow-inner">
          <QRCodeSVG value={targetUrl} size={196} level="M" includeMargin={false} />
          <div className="mt-2 font-mono text-[11px] font-semibold text-slate-700 truncate max-w-full">
            {targetUrl}
          </div>
        </div>

        <div className="space-y-1.5">
          {urls.map((u) => (
            <div
              key={u}
              onClick={() => setSelected(u)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition ${
                selected === u
                  ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                  : "border-white/10 bg-slate-950/60 text-slate-300 hover:bg-white/5"
              }`}
            >
              <span className="flex-1 truncate font-mono">{u}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void copy(u);
                }}
                className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                title="Скопировать"
              >
                {copiedUrl === u ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 text-[11px] text-slate-400 leading-relaxed">
          Для игры <strong className="text-slate-200">через интернет</strong> без проброса портов:
          установите всем <span className="text-amber-300">Tailscale</span> (или ZeroTier) и
          отправьте выданный адрес <code className="text-slate-200">100.x.y.z:3000</code>.
        </div>
      </div>
    </div>,
    document.body
  );
}
