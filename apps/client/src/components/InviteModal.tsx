import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, X } from "lucide-react";

interface InviteModalProps {
  open: boolean;
  onClose: () => void;
}

export function InviteModal({ open, onClose }: InviteModalProps) {
  const [urls, setUrls] = useState<string[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch("/api/health")
      .then((r) => r.json())
      .then((data: { lanUrls?: string[] }) => {
        const list = data.lanUrls ?? [window.location.origin];
        setUrls(list);
        setSelected(list[0] ?? window.location.origin);
      })
      .catch(() => {
        setUrls([window.location.origin]);
        setSelected(window.location.origin);
      });
  }, [open]);

  if (!open) return null;

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-100">Пригласить в LAN</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex justify-center rounded-2xl bg-white p-4">
          <QRCodeSVG value={selected || window.location.origin} size={180} />
        </div>

        <div className="space-y-1.5">
          {urls.map((u) => (
            <div
              key={u}
              onClick={() => setSelected(u)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer ${
                selected === u
                  ? "border-amber-500/60 bg-amber-500/10 text-amber-200"
                  : "border-slate-800 bg-slate-950/70 text-slate-300"
              }`}
            >
              <span className="flex-1 truncate font-mono">{u}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void copy(u);
                }}
                className="text-slate-400 hover:text-slate-100"
                title="Скопировать"
              >
                {copied && selected === u ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-[11px] text-slate-400 leading-relaxed">
          Для игры <strong className="text-slate-200">через интернет</strong> без проброса портов:
          установите всем участникам <span className="text-amber-300">Tailscale</span> (или ZeroTier) и
          отправьте Tailscale-адрес (`100.x.y.z:3000`).
        </div>
      </div>
    </div>
  );
}
