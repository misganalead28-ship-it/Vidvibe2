import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowRight,
  AtSign,
  ChevronLeft,
  Hash,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  Sparkles,
  Subtitles,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { TRACKS, trackUrl } from '../music';
import type { MediaKind, PostCategory, PublishPayload, TextStyle } from '../types';
import { combineCssFilters, LIVE_EFFECTS, overlayStyle, type OverlayEffect } from './liveEffects';
import { DEFAULT_TEXT_LOOK, FONTS, TEXT_COLORS, TextLayer } from './TextLayer';
import { FILTERS, type SavedDraftMeta } from './UploadView';

type EditorTool = 'none' | 'edit' | 'sound' | 'text' | 'effects' | 'magic' | 'captions';

interface EditSnapshot {
  filter: string;
  overlay: OverlayEffect;
  start: number;
  end: number;
  speed: number;
  mute: boolean;
  music: string;
  text: string;
  textStyle: TextStyle;
}

const SPEEDS = [0.5, 1, 1.5, 2];
const MAGIC_PRESETS: { label: string; filter: string; overlay: OverlayEffect; speed?: number }[] = [
  { label: 'Reset', filter: 'none', overlay: 'none', speed: 1 },
  { label: 'Auto Gold', filter: 'sepia(0.28) saturate(1.45) brightness(1.06)', overlay: 'warmframe' },
  { label: 'Cinema', filter: 'contrast(1.18) saturate(1.25) brightness(0.95)', overlay: 'vignette' },
  { label: 'Soft Glow', filter: 'brightness(1.12) contrast(0.92) saturate(1.1)', overlay: 'lightleak' },
  { label: 'Vivid Pop', filter: 'saturate(1.75) contrast(1.08)', overlay: 'none' },
  { label: 'Noir Film', filter: 'grayscale(1) contrast(1.38)', overlay: 'vignette' },
];

const fmtTime = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

interface VideoEditorProps {
  file: File;
  kind: MediaKind;
  initialFilter?: string;
  initialMusic?: string;
  initialSpeed?: number;
  onBack: () => void;
  onReplaceFile: (file: File) => void;
  onPost: (payload: PublishPayload) => void;
  onSaveDraft?: (draft: SavedDraftMeta) => void;
  signedIn?: boolean;
  onSignIn?: () => void;
  toast: (msg: string) => void;
}

export function VideoEditor({
  file,
  kind,
  initialFilter = 'none',
  initialMusic = '',
  initialSpeed = 1,
  onBack,
  onReplaceFile,
  onPost,
  onSaveDraft,
  signedIn = true,
  onSignIn,
  toast,
}: VideoEditorProps) {
  const [url, setUrl] = useState('');
  const [duration, setDuration] = useState(kind === 'image' ? 3 : 0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [tool, setTool] = useState<EditorTool>('none');
  const [showPostStep, setShowPostStep] = useState(false);
  const [thumbs, setThumbs] = useState<string[]>([]);

  const [filter, setFilter] = useState(initialFilter);
  const [overlay, setOverlay] = useState<OverlayEffect>('none');
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(kind === 'image' ? 3 : 0);
  const [speed, setSpeed] = useState(initialSpeed);
  const [mute, setMute] = useState(false);
  const [music, setMusic] = useState(initialMusic);
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [musicPreviewUrl, setMusicPreviewUrl] = useState('');
  const [text, setText] = useState('');
  const [textStyle, setTextStyle] = useState<TextStyle>({});
  const [caption, setCaption] = useState('');
  const [cat, setCat] = useState<PostCategory>('News');
  const [phone, setPhone] = useState('');

  const [history, setHistory] = useState<EditSnapshot[]>([]);
  const [future, setFuture] = useState<EditSnapshot[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const soundInputRef = useRef<HTMLInputElement | null>(null);
  const trackStripRef = useRef<HTMLDivElement | null>(null);
  const imageTimerRef = useRef<number | null>(null);

  const snapshot = useCallback(
    (): EditSnapshot => ({
      filter,
      overlay,
      start,
      end,
      speed,
      mute,
      music,
      text,
      textStyle,
    }),
    [filter, overlay, start, end, speed, mute, music, text, textStyle]
  );

  const pushHistory = useCallback(() => {
    setHistory((h) => [...h.slice(-19), snapshot()]);
    setFuture([]);
  }, [snapshot]);

  const applySnapshot = (s: EditSnapshot) => {
    setFilter(s.filter);
    setOverlay(s.overlay);
    setStart(s.start);
    setEnd(s.end);
    setSpeed(s.speed);
    setMute(s.mute);
    setMusic(s.music);
    setText(s.text);
    setTextStyle(s.textStyle);
  };

  const undo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [snapshot(), ...f.slice(0, 19)]);
    applySnapshot(prev);
  };

  const redo = () => {
    if (!future.length) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-19), snapshot()]);
    applySnapshot(next);
  };

  // Create object URL for picked file
  useEffect(() => {
    const nextUrl = URL.createObjectURL(file);
    setUrl(nextUrl);
    setThumbs([]);
    setCurrentTime(0);
    setStart(0);
    if (kind === 'image') {
      setDuration(3);
      setEnd(3);
      setThumbs([nextUrl, nextUrl, nextUrl, nextUrl, nextUrl]);
    } else {
      setDuration(0);
      setEnd(0);
    }
    return () => URL.revokeObjectURL(nextUrl);
  }, [file, kind]);

  // Object URL for custom picked audio
  useEffect(() => {
    if (!musicFile) {
      setMusicPreviewUrl('');
      return;
    }
    const nextUrl = URL.createObjectURL(musicFile);
    setMusicPreviewUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [musicFile]);

  // Extract video frame thumbnails for the timeline strip
  useEffect(() => {
    if (kind !== 'video' || !url) return;
    let cancelled = false;
    const vid = document.createElement('video');
    vid.src = url;
    vid.muted = true;
    vid.playsInline = true;
    vid.crossOrigin = 'anonymous';

    const generate = async () => {
      const dur = vid.duration;
      if (!Number.isFinite(dur) || dur <= 0) return;
      const count = 6;
      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const frames: string[] = [];
      for (let i = 0; i < count; i++) {
        if (cancelled) return;
        const targetTime = Math.min(dur - 0.05, (dur * i) / count);
        await new Promise<void>((resolve) => {
          const done = () => {
            vid.removeEventListener('seeked', done);
            resolve();
          };
          vid.addEventListener('seeked', done);
          vid.currentTime = Math.max(0, targetTime);
          window.setTimeout(done, 450);
        });
        try {
          ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
          frames.push(canvas.toDataURL('image/jpeg', 0.55));
        } catch {
          // ignore canvas errors
        }
      }
      if (!cancelled && frames.length) setThumbs(frames);
    };

    vid.addEventListener('loadeddata', generate);
    return () => {
      cancelled = true;
      vid.removeEventListener('loadeddata', generate);
      vid.src = '';
    };
  }, [kind, url]);

  // Sync video playback speed / mute / play state
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || kind !== 'video') return;
    vid.playbackRate = speed;
    vid.muted = mute;
    if (playing && !showPostStep) {
      vid.play().catch(() => setPlaying(false));
    } else {
      vid.pause();
    }
  }, [playing, speed, mute, kind, url, showPostStep]);

  // Simulated playback clock for photos (3s loop)
  useEffect(() => {
    if (kind !== 'image' || !playing || showPostStep) {
      if (imageTimerRef.current !== null) {
        window.clearInterval(imageTimerRef.current);
        imageTimerRef.current = null;
      }
      return;
    }
    imageTimerRef.current = window.setInterval(() => {
      setCurrentTime((t) => {
        const next = t + 0.08 * speed;
        return next >= (end || 3) ? start : next;
      });
    }, 80);
    return () => {
      if (imageTimerRef.current !== null) {
        window.clearInterval(imageTimerRef.current);
        imageTimerRef.current = null;
      }
    };
  }, [kind, playing, speed, start, end, showPostStep]);

  // Sync background music audio preview
  const activeAudioSrc = musicPreviewUrl || (music ? trackUrl(music) : '');
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (activeAudioSrc && playing && !showPostStep) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [activeAudioSrc, playing, showPostStep]);

  const effectiveDuration = Math.max(1, duration || (kind === 'image' ? 3 : 1));
  const playheadPct = Math.max(0, Math.min(100, (currentTime / effectiveDuration) * 100));
  const trimStartPct = Math.max(0, Math.min(100, (start / effectiveDuration) * 100));
  const trimEndPct = Math.max(0, Math.min(100, ((end || effectiveDuration) / effectiveDuration) * 100));

  const rulerMarks = useMemo(() => {
    const total = Math.ceil(effectiveDuration);
    const step = total <= 5 ? 1 : total <= 15 ? 3 : total <= 40 ? 5 : 10;
    const marks: number[] = [];
    for (let s = 0; s <= total; s += step) marks.push(s);
    return marks;
  }, [effectiveDuration]);

  const combinedFilter = combineCssFilters(filter);
  const selectedTrackName = musicFile
    ? musicFile.name.replace(/\.[^.]+$/, '')
    : (music && TRACKS[music]?.[0]) || '';

  const scrubTimeline = (clientX: number) => {
    const el = trackStripRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const target = ratio * effectiveDuration;
    setCurrentTime(target);
    if (videoRef.current && kind === 'video') {
      videoRef.current.currentTime = target;
    }
  };

  const handleReplacePick = (e: ChangeEvent<HTMLInputElement>) => {
    const nextFile = e.target.files?.[0];
    e.target.value = '';
    if (!nextFile) return;
    onReplaceFile(nextFile);
  };

  const handleSoundPick = (e: ChangeEvent<HTMLInputElement>) => {
    const nextAudio = e.target.files?.[0];
    e.target.value = '';
    if (!nextAudio) return;
    pushHistory();
    setMusicFile(nextAudio);
    setMusic('');
    toast(`Sound added: ${nextAudio.name}`);
  };

  const handleSaveDraft = () => {
    onSaveDraft?.({
      id: 'd-' + Date.now(),
      caption: caption.trim() || text.trim() || file.name,
      text: text.trim(),
      filter: combinedFilter,
      music,
      cat,
      savedAt: Date.now(),
    });
  };

  const handleFinalPost = () => {
    if (!signedIn) {
      onSignIn?.();
      return;
    }
    onPost({
      file,
      kind,
      filter: combinedFilter,
      start: Math.max(0, start),
      end: end > start ? end : effectiveDuration,
      speed,
      text: text.trim(),
      textStyle,
      music: musicFile ? '' : music,
      musicFile,
      mute,
      cat,
      caption: caption.trim(),
      phone: phone.trim(),
    });
  };

  const overlayCss = overlayStyle(overlay);
  const fullTextLook = { ...DEFAULT_TEXT_LOOK, ...textStyle };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-black text-white">
      <div className="relative flex flex-col w-full max-w-md h-full bg-black overflow-hidden">
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleReplacePick}
          className="sr-only"
        />
        <input
          ref={soundInputRef}
          type="file"
          accept="audio/*"
          onChange={handleSoundPick}
          className="sr-only"
        />
        {activeAudioSrc && <audio ref={audioRef} src={activeAudioSrc} loop />}

        {/* Top Bar: Back (<) and Next (red →) */}
        <div className="flex items-center justify-between px-3.5 pt-3.5 pb-2 z-20 shrink-0">
          <button
            type="button"
            aria-label="Back"
            onClick={() => (showPostStep ? setShowPostStep(false) : onBack())}
            className="w-10 h-10 rounded-full bg-[#1f1f24] hover:bg-[#2c2c33] flex items-center justify-center text-white transition"
          >
            <ChevronLeft size={22} />
          </button>
          {showPostStep ? (
            <span className="text-sm font-extrabold">Post</span>
          ) : null}
          <button
            type="button"
            aria-label={showPostStep ? 'Post video' : 'Next'}
            onClick={() => (showPostStep ? handleFinalPost() : setShowPostStep(true))}
            className="w-10 h-10 rounded-full bg-[#ff2d55] hover:bg-[#e11d48] flex items-center justify-center text-white shadow-lg transition"
          >
            <ArrowRight size={20} />
          </button>
        </div>

        {/* Center Preview Stage */}
        <div
          className={`flex-1 min-h-0 flex items-center justify-center px-6 ${
            fullscreen ? 'pb-4' : 'py-1'
          }`}
        >
          <div
            onClick={() => setPlaying((p) => !p)}
            className={`relative bg-[#070709] border border-white/10 rounded-2xl overflow-hidden flex items-center justify-center cursor-pointer ${
              fullscreen ? 'w-full h-full' : 'h-full aspect-[9/16] max-w-full'
            }`}
          >
            {url ? (
              kind === 'image' ? (
                <img
                  src={url}
                  alt="Preview"
                  style={{ filter: combinedFilter }}
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <video
                  ref={videoRef}
                  src={url}
                  playsInline
                  autoPlay
                  muted={mute}
                  style={{ filter: combinedFilter }}
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration || 0;
                    if (Number.isFinite(dur) && dur > 0) {
                      setDuration(dur);
                      setEnd(dur);
                    }
                  }}
                  onTimeUpdate={(e) => {
                    const t = e.currentTarget.currentTime;
                    const maxEnd = end > start ? end : effectiveDuration;
                    if (t >= maxEnd) {
                      e.currentTarget.currentTime = start;
                      setCurrentTime(start);
                    } else {
                      setCurrentTime(t);
                    }
                  }}
                  className="w-full h-full object-contain bg-black"
                />
              )
            ) : null}

            {overlayCss && (
              <div className="absolute inset-0 pointer-events-none" style={overlayCss} />
            )}

            {text && <TextLayer text={text} look={textStyle} />}

            {!playing && !showPostStep && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/20 pointer-events-none">
                <span className="w-14 h-14 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center">
                  <Play size={26} fill="#fff" color="#fff" />
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Transport Controls Row */}
        {!showPostStep && (
          <div className="flex items-center justify-between px-4 py-2 shrink-0">
            <span className="text-xs font-mono tabular-nums text-white/90 min-w-[82px]">
              {fmtTime(currentTime)}
              <span className="text-white/45">/{fmtTime(effectiveDuration)}</span>
            </span>

            <button
              type="button"
              aria-label={playing ? 'Pause' : 'Play'}
              onClick={() => setPlaying((p) => !p)}
              className="p-2 text-white hover:scale-105 transition"
            >
              {playing ? (
                <Pause size={22} fill="#fff" color="#fff" />
              ) : (
                <Play size={22} fill="#fff" color="#fff" />
              )}
            </button>

            <div className="flex items-center gap-3 min-w-[82px] justify-end">
              <button
                type="button"
                aria-label="Undo"
                disabled={!history.length}
                onClick={undo}
                className="text-white/80 disabled:text-white/25"
              >
                <Undo2 size={18} />
              </button>
              <button
                type="button"
                aria-label="Redo"
                disabled={!future.length}
                onClick={redo}
                className="text-white/80 disabled:text-white/25"
              >
                <Redo2 size={18} />
              </button>
              <button
                type="button"
                aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen preview'}
                onClick={() => setFullscreen((f) => !f)}
                className="text-white/85"
              >
                {fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
            </div>
          </div>
        )}

        {/* Timeline & Audio Lane */}
        {!fullscreen && !showPostStep && (
          <div className="relative px-3 pb-3 pt-1 space-y-2.5 shrink-0">
            {/* Ruler */}
            <div className="pl-12 pr-10 flex items-center justify-between text-[10px] font-mono text-white/50">
              {rulerMarks.map((s) => (
                <span key={s}>{fmtTime(s)}</span>
              ))}
            </div>

            {/* Clip Thumbnail Strip + Mute toggle + Add/Replace (+) */}
            <div className="relative flex items-center gap-2">
              <button
                type="button"
                aria-label={mute ? 'Unmute original audio' : 'Mute original audio'}
                onClick={() => {
                  pushHistory();
                  setMute((m) => !m);
                }}
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition ${
                  mute ? 'bg-red-600/30 text-red-300' : 'text-white/75 hover:bg-white/10'
                }`}
              >
                {mute ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>

              <div
                ref={trackStripRef}
                onPointerDown={(e) => scrubTimeline(e.clientX)}
                className="relative flex-1 h-12 rounded-xl overflow-hidden bg-[#18181c] border border-white/15 cursor-pointer flex"
              >
                {thumbs.length > 0 ? (
                  thumbs.filter(Boolean).map((src, i) => (
                    <img
                      key={i}
                      src={src}
                      alt=""
                      className="flex-1 min-w-0 h-full object-cover"
                    />
                  ))
                ) : (
                  <div className="w-full h-full bg-gradient-to-r from-[#24242b] to-[#1a1a20]" />
                )}

                {/* Trim range indicator */}
                <div
                  className="absolute inset-y-0 border-2 border-[#d4af67] rounded-lg pointer-events-none"
                  style={{
                    left: `${trimStartPct}%`,
                    width: `${Math.max(2, trimEndPct - trimStartPct)}%`,
                  }}
                />
                {/* White playhead */}
                <div
                  className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_6px_rgba(255,255,255,0.85)] pointer-events-none"
                  style={{ left: `${playheadPct}%` }}
                />
              </div>

              <button
                type="button"
                aria-label="Replace or add media"
                onClick={() => replaceInputRef.current?.click()}
                className="w-9 h-9 rounded-xl bg-white text-black flex items-center justify-center shrink-0 shadow-md"
              >
                <Plus size={20} strokeWidth={2.5} />
              </button>
            </div>

            {/* Audio Lane ("Add sound" pill matching screenshot) */}
            <div className="pl-11 pr-11">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTool(tool === 'sound' ? 'none' : 'sound')}
                  className="flex-1 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#1a1a1f] hover:bg-[#23232a] border border-white/10 text-xs font-bold text-white/95 truncate transition"
                >
                  <Music size={14} className="shrink-0 text-white" />
                  <span className="truncate">
                    {selectedTrackName || 'Add sound'}
                  </span>
                </button>
                {(music || musicFile) && (
                  <button
                    type="button"
                    aria-label="Remove sound"
                    onClick={() => {
                      pushHistory();
                      setMusic('');
                      setMusicFile(null);
                    }}
                    className="w-9 h-9 rounded-xl bg-[#1a1a1f] border border-white/10 flex items-center justify-center text-white/75 shrink-0"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Expanded Tool Panel */}
        {!fullscreen && !showPostStep && tool !== 'none' && (
          <div className="px-3 pb-2 shrink-0 max-h-48 overflow-y-auto no-scrollbar">
            <div className="rounded-2xl bg-[#141418] border border-white/12 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold capitalize text-white/90">{tool}</span>
                <button
                  type="button"
                  aria-label="Close tool"
                  onClick={() => setTool('none')}
                  className="text-white/60 hover:text-white"
                >
                  <X size={15} />
                </button>
              </div>

              {tool === 'edit' && (
                <div className="space-y-2.5 text-xs">
                  {kind === 'video' && duration > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-white/75">
                        <span>Start: {fmtTime(start)}</span>
                        <span>End: {fmtTime(end || duration)}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, (end || duration) - 0.5)}
                        step={0.1}
                        value={start}
                        onChange={(e) => setStart(Number(e.target.value))}
                        className="w-full accent-[#d4af67]"
                      />
                      <input
                        type="range"
                        min={Math.min(duration, start + 0.5)}
                        max={duration}
                        step={0.1}
                        value={end || duration}
                        onChange={(e) => setEnd(Number(e.target.value))}
                        className="w-full accent-[#ff2d55]"
                      />
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <span className="text-white/70 mr-1">Speed:</span>
                    {SPEEDS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => {
                          pushHistory();
                          setSpeed(sp);
                        }}
                        className={`px-2.5 py-1 rounded-full font-bold ${
                          speed === sp
                            ? 'bg-white text-black'
                            : 'bg-white/10 text-white/85'
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tool === 'sound' && (
                <div className="space-y-2">
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => soundInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-full bg-[#ff2d55] text-white text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      + From phone
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        pushHistory();
                        setMusic('');
                        setMusicFile(null);
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 ${
                        !music && !musicFile
                          ? 'bg-white text-black'
                          : 'bg-white/10 text-white'
                      }`}
                    >
                      None
                    </button>
                    {Object.entries(TRACKS).map(([id, def]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          pushHistory();
                          setMusicFile(null);
                          setMusic(id);
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 ${
                          music === id && !musicFile
                            ? 'bg-[#d4af67] text-black'
                            : 'bg-white/10 text-white'
                        }`}
                      >
                        ♪ {def[0]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tool === 'text' && (
                <div className="space-y-2 text-xs">
                  <input
                    value={text}
                    maxLength={80}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Add text on video..."
                    className="input-glass w-full rounded-xl px-3 py-1.5 text-sm"
                  />
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                    {Object.keys(FONTS).map((fontName) => (
                      <button
                        key={fontName}
                        type="button"
                        onClick={() => {
                          pushHistory();
                          setTextStyle((s) => ({ ...s, font: fontName }));
                        }}
                        className={`px-2.5 py-1 rounded-full font-bold whitespace-nowrap shrink-0 ${
                          fullTextLook.font === fontName
                            ? 'bg-white text-black'
                            : 'bg-white/10 text-white'
                        }`}
                      >
                        {fontName}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {TEXT_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Color ${c}`}
                        onClick={() => {
                          pushHistory();
                          setTextStyle((s) => ({ ...s, color: c }));
                        }}
                        style={{ background: c }}
                        className={`w-6 h-6 rounded-full shrink-0 border-2 ${
                          fullTextLook.color === c ? 'border-white scale-110' : 'border-transparent'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {tool === 'effects' && (
                <div className="space-y-2">
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                    {LIVE_EFFECTS.filter((o) => o.overlay || o.id === 'none').map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          pushHistory();
                          setOverlay(opt.overlay || 'none');
                          if (opt.filter) setFilter(opt.filter);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                          overlay === (opt.overlay || 'none')
                            ? 'bg-[#ff2d55] text-white'
                            : 'bg-white/10 text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                    {FILTERS.map(([css, label]) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          pushHistory();
                          setFilter(css);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                          filter === css
                            ? 'bg-[#d4af67] text-black'
                            : 'bg-white/10 text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tool === 'magic' && (
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {MAGIC_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        pushHistory();
                        setFilter(p.filter);
                        setOverlay(p.overlay);
                        if (p.speed) setSpeed(p.speed);
                        toast(`Applied ${p.label}`);
                      }}
                      className="px-3 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}

              {tool === 'captions' && (
                <div className="space-y-2 text-xs">
                  <input
                    value={caption}
                    maxLength={220}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Write a caption (optional)..."
                    className="input-glass w-full rounded-xl px-3 py-1.5 text-sm"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCaption((c) => c + (c && !c.endsWith(' ') ? ' ' : '') + '#')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/12 font-bold"
                    >
                      <Hash size={12} /> Hashtags
                    </button>
                    <button
                      type="button"
                      onClick={() => setCaption((c) => c + (c && !c.endsWith(' ') ? ' ' : '') + '@')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/12 font-bold"
                    >
                      <AtSign size={12} /> Mention
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Bottom Dark Square Toolbar matching screenshot */}
        {!showPostStep && (
          <div className="px-2 pb-3 pt-1 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0 bg-black">
            {(
              [
                ['edit', 'Edit', Scissors],
                ['sound', 'Sound', Music],
                ['text', 'Text', Type],
                ['effects', 'Effects', Sparkles],
                ['magic', 'Magic', Wand2],
                ['captions', 'Captions', Subtitles],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTool(tool === id ? 'none' : id)}
                className={`min-w-[68px] flex-1 py-2.5 px-2 rounded-2xl flex flex-col items-center justify-center gap-1 transition border ${
                  tool === id
                    ? 'bg-[#2a2a32] border-white/30 text-white'
                    : 'bg-[#17171b] border-white/5 text-white/85 hover:bg-[#1f1f25]'
                }`}
              >
                <Icon size={20} />
                <span className="text-[11px] font-semibold">{label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Post Details Bottom Sheet (after tapping red →) */}
        {showPostStep && (
          <div className="px-4 pb-5 pt-3 bg-[#111114] border-t border-white/10 space-y-3 shrink-0 rounded-t-3xl">
            <input
              value={caption}
              maxLength={220}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a caption (optional)..."
              className="input-glass w-full rounded-2xl px-4 py-2.5 text-sm"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCaption((c) => c + (c && !c.endsWith(' ') ? ' ' : '') + '#')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/12 text-xs font-bold"
              >
                <Hash size={12} /> Hashtags
              </button>
              <button
                type="button"
                onClick={() => setCaption((c) => c + (c && !c.endsWith(' ') ? ' ' : '') + '@')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/12 text-xs font-bold"
              >
                <AtSign size={12} /> Mention
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              {(['News', 'Market', 'Entertainment'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    cat === c ? 'bg-[#d4af67] text-black' : 'bg-white/10 text-white/80'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            {cat === 'Market' && (
              <input
                value={phone}
                maxLength={30}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone / WhatsApp (optional)"
                className="input-glass w-full rounded-2xl px-4 py-2 text-sm"
              />
            )}
            <div className="flex gap-2 pt-1">
              {onSaveDraft && (
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="px-5 py-3 rounded-2xl bg-white/12 text-white font-bold text-sm"
                >
                  Draft
                </button>
              )}
              <button
                type="button"
                onClick={handleFinalPost}
                className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-[#ff2d55] to-[#e11d48] text-white font-extrabold text-sm shadow-lg"
              >
                {signedIn ? 'Post' : 'Sign in to Post'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
