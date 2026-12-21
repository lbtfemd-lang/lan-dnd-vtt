import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, X } from "lucide-react";
import { useModalFocus } from "../lib/useModalFocus";

interface InviteModalProps {
  open: boolean;
  onClose: () => void;
}

export function InviteModal({ open, onClose }: InviteModalProps) {
  const [urls, setUrls] = useState<string[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const dialogRef = useModalFocus(open, onClose);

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
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Пригласить в LAN"
        tabIndex={-1}
        className="vtt-metal vtt-pop w-full max-w-sm rounded-lg p-6 space-y-4 focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="vtt-serif text-lg font-normal text-[#ffdf8d]">Пригласить в LAN</h2>
            <p className="text-xs text-[#b5a795]">Отсканируйте QR или скопируйте ссылку</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#b5a795] hover:bg-white/10 hover:text-[#f8eaca]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col items-center justify-center rounded-lg border border-[#a88955]/35 bg-[#f8f3e8] p-5 shadow-inner">
          <QRCodeSVG value={targetUrl} size={196} level="M" includeMargin={false} />
          <div className="mt-2 font-mono text-[11px] font-semibold text-[#231d24] truncate max-w-full">
            {targetUrl}
          </div>
        </div>

        <div className="space-y-1.5">
          {urls.map((u) => (
            <div
              key={u}
              onClick={() => setSelected(u)}
              className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs cursor-pointer transition-colors ${
                selected === u
                  ? "border-[#d6b77f] bg-[#241c14] text-[#ffdf8d]"
                  : "border-[#a88955]/25 bg-[#141218] text-[#dcd2c0] hover:border-[#a88955]/55"
              }`}
            >
              <span className="flex-1 truncate font-mono">{u}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void copy(u);
                }}
                className="rounded p-1 text-[#b5a795] hover:bg-white/10 hover:text-[#f8eaca]"
                title="Скопировать"
              >
                {copiedUrl === u ? (
                  <Check className="h-3.5 w-3.5 text-[#6bd597]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>

        <div className="rounded-md border border-[#a88955]/20 bg-[#141218] p-3 text-xs text-[#b5a795] leading-relaxed">
          Для игры <strong className="text-[#f8eaca]">через интернет</strong> без проброса портов:
          установите всем <span className="text-[#e6c48b]">Tailscale</span> (или ZeroTier) и
          отправьте выданный адрес <code className="text-[#f8eaca]">100.x.y.z:3000</code>.
        </div>
      </div>
    </div>,
    document.body
  );
}
