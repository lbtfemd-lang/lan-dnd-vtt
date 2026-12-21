import { useRef, useState } from "react";
import { Music, Pause, Play, Trash2, Upload, Volume2, VolumeX } from "lucide-react";
import { useVttStore } from "../store";

export function AudioPanel() {
  const {
    me,
    audioSfx,
    ambient,
    localVolume,
    setLocalVolume,
    setAmbient,
    createSfx,
    deleteSfx,
    playSfx,
    uploadAsset,
  } = useVttStore();

  const ambientInputRef = useRef<HTMLInputElement | null>(null);
  const sfxInputRef = useRef<HTMLInputElement | null>(null);
  const [sfxName, setSfxName] = useState("");
  const isDm = me?.role === "dm";

  const handleUploadAmbient = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const asset = await uploadAsset(file, "audio");
    if (!asset) return;
    const title = file.name.replace(/\.[^.]+$/, "").slice(0, 48);
    await setAmbient({ assetId: asset.id, title, volume: ambient.volume, playing: true });
  };

  const handleUploadSfx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const asset = await uploadAsset(file, "audio");
    if (!asset) return;
    const name = sfxName.trim() || file.name.replace(/\.[^.]+$/, "").slice(0, 24);
    setSfxName("");
    await createSfx(name, asset.id, 0.75);
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto p-3 space-y-4">
      {/* Local player volume */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-300">
          <span className="flex items-center gap-1.5 font-medium">
            {localVolume === 0 ? <VolumeX className="h-3.5 w-3.5 text-slate-500" /> : <Volume2 className="h-3.5 w-3.5 text-amber-400" />}
            Моя громкость
          </span>
          <span className="font-mono text-[11px] text-slate-400">{Math.round(localVolume * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(localVolume * 100)}
          onChange={(e) => setLocalVolume(Number(e.target.value) / 100)}
          className="w-full accent-amber-500"
        />
      </div>

      {/* Ambient track */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          <Music className="h-3 w-3" />
          Фоновый эмбиент
        </div>

        <div className="text-xs text-slate-200 truncate">
          {ambient.title || (ambient.url ? "Трек загружен" : "Не выбран")}
        </div>

        {isDm && (
          <>
            <div className="flex gap-1.5">
              <input
                ref={ambientInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={handleUploadAmbient}
              />
              <button
                type="button"
                onClick={() => ambientInputRef.current?.click()}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-dashed border-slate-600 py-1.5 text-xs text-slate-300 hover:border-amber-500 hover:text-amber-300"
              >
                <Upload className="h-3.5 w-3.5" />
                Трек (MP3/OGG)
              </button>
              <button
                type="button"
                disabled={!ambient.assetId}
                onClick={() =>
                  void setAmbient({
                    assetId: ambient.assetId,
                    title: ambient.title,
                    volume: ambient.volume,
                    playing: !ambient.playing,
                  })
                }
                className="flex h-8 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40"
              >
                {ambient.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
                <span>Громкость для всех</span>
                <span>{Math.round(ambient.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(ambient.volume * 100)}
                onChange={(e) =>
                  void setAmbient({
                    assetId: ambient.assetId,
                    title: ambient.title,
                    volume: Number(e.target.value) / 100,
                    playing: ambient.playing,
                  })
                }
                className="w-full accent-amber-500"
              />
            </div>
          </>
        )}
      </div>

      {/* One-shot SFX */}
      <div className="space-y-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Звуковые эффекты (SFX)
        </div>

        {isDm && (
          <div className="flex gap-1.5">
            <input
              ref={sfxInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={handleUploadSfx}
            />
            <input
              type="text"
              value={sfxName}
              onChange={(e) => setSfxName(e.target.value)}
              placeholder="Название (напр. Гром)"
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => sfxInputRef.current?.click()}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs text-slate-200 hover:bg-slate-700"
              title="Загрузить SFX"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {audioSfx.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
            SFX-кнопок пока нет.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {audioSfx.map((s) => (
              <div
                key={s.id}
                className="flex items-center rounded-lg border border-slate-700 bg-slate-800/80 overflow-hidden"
              >
                <button
                  type="button"
                  disabled={!isDm}
                  onClick={() => playSfx(s.id)}
                  className="flex-1 truncate px-2.5 py-2 text-left text-xs font-medium text-slate-100 hover:bg-amber-500/20 disabled:opacity-70"
                  title={s.name}
                >
                  {s.name}
                </button>
                {isDm && (
                  <button
                    type="button"
                    onClick={() => void deleteSfx(s.id)}
                    className="px-1.5 py-2 text-slate-500 hover:text-red-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
