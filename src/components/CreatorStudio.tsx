import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Archive,
  Camera,
  Image as ImageIcon,
  Music,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Type,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { TRACKS } from '../music';
import type { PostCategory, PublishPayload, TextStyle } from '../types';
import {
  BEAUTIFY_PRESETS,
  combineCssFilters,
  LIVE_EFFECTS,
  overlayStyle,
  type BeautifyPreset,
  type OverlayEffect,
} from './liveEffects';
import {
  FILTERS,
  UploadView,
  type SavedDraftMeta,
  type UploadInitialDraft,
} from './UploadView';
import { VideoEditor } from './VideoEditor';

interface TemplatePreset {
  id: string;
  title: string;
  meta: string;
  group: 'For You' | 'Gold' | 'Music' | 'Market';
  image: string;
  filter: string;
  music: string;
  text: string;
  textStyle: TextStyle;
  cat: PostCategory;
}

const TEMPLATES: TemplatePreset[] = [
  {
    id: 'coffee-gold',
    title: 'Morning Coffee',
    meta: 'Golden filter • Coffee Morning',
    group: 'Gold',
    image: '/src/assets/images/aleta_coffee_market_1798136899064.jpg',
    filter: 'sepia(0.3) saturate(1.6) brightness(1.05)',
    music: 'coffee',
    text: 'Fresh morning vibe',
    textStyle: { font: 'Script', color: '#f7e7be', back: 'rgba(0,0,0,.45)', place: '22%', size: 28, effect: 'shadow' },
    cat: 'Market',
  },
  {
    id: 'aleta-sunrise',
    title: 'City Sunrise',
    meta: 'Film filter • Aleta Sunrise',
    group: 'For You',
    image: '/src/assets/images/aleta_town_street_1798136901625.jpg',
    filter: 'contrast(1.15) saturate(1.35) brightness(0.95)',
    music: 'aleta',
    text: 'Golden Hour',
    textStyle: { font: 'Poster', color: '#ffd400', back: 'none', place: '40%', size: 36, effect: 'outline' },
    cat: 'News',
  },
  {
    id: 'cultural-dance',
    title: 'Dance Beat',
    meta: 'Vivid filter • Dance Beat',
    group: 'Music',
    image: '/src/assets/images/aleta_cultural_dance_1798136903435.jpg',
    filter: 'saturate(1.8)',
    music: 'dance',
    text: 'Feel the Beat',
    textStyle: { font: 'Fancy', color: '#ffffff', back: 'rgba(255,45,85,.7)', place: '58%', size: 28, effect: 'neon' },
    cat: 'Entertainment',
  },
  {
    id: 'local-shop',
    title: 'Shop Promo',
    meta: 'Bright filter • Calm Night',
    group: 'Market',
    image: '/src/assets/images/aleta_green_hotel_1798136902121.jpg',
    filter: 'brightness(1.2)',
    music: 'calm',
    text: 'Open Today',
    textStyle: { font: 'Modern', color: '#111111', back: '#d4af67', place: '16%', size: 24, effect: 'plain' },
    cat: 'Market',
  },
  {
    id: 'match-day',
    title: 'Match Highlight',
    meta: 'Contrast filter • Tizita',
    group: 'For You',
    image: '/src/assets/images/aleta_football_match_1798136901258.jpg',
    filter: 'contrast(1.4)',
    music: 'tizita',
    text: 'MATCH DAY',
    textStyle: { font: 'Poster', color: '#ffffff', back: 'rgba(0,0,0,.6)', place: '14%', size: 34, effect: 'shadow' },
    cat: 'Entertainment',
  },
];

const TEMPLATE_GROUPS = ['For You', 'Gold', 'Music', 'Market'] as const;
const SPEEDS = [0.5, 1, 1.5, 2];
const TIMERS = [0, 3, 10];
const DRAFTS_KEY = 'vidvibe-drafts';
const MAX_RECORD_SEC = 60;

interface CreatorStudioProps {
  onClose: () => void;
  onAdd: (payload: PublishPayload) => void;
  onOpenLive: () => void;
  creator: string;
  signedIn: boolean;
  onSignIn: () => void;
  toast: (msg: string) => void;
}

export function CreatorStudio({
  onClose,
  onAdd,
  onOpenLive,
  creator,
  signedIn,
  onSignIn,
  toast,
}: CreatorStudioProps) {
  const [studioMode, setStudioMode] = useState<'camera' | 'create' | 'upload'>('camera');
  const [captureKind, setCaptureKind] = useState<'video' | 'photo'>('video');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [filter, setFilter] = useState('none');
  const [beautify, setBeautify] = useState<BeautifyPreset>(BEAUTIFY_PRESETS[0]);
  const [overlay, setOverlay] = useState<OverlayEffect>('none');
  const [showFilters, setShowFilters] = useState(false);
  const [music, setMusic] = useState('');
  const [showSounds, setShowSounds] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [timerSec, setTimerSec] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [camError, setCamError] = useState('');
  const [templateGroup, setTemplateGroup] = useState<(typeof TEMPLATE_GROUPS)[number]>('For You');
  const [initialDraft, setInitialDraft] = useState<UploadInitialDraft | null>(null);
  const [showDrafts, setShowDrafts] = useState(false);
  const [drafts, setDrafts] = useState<SavedDraftMeta[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(DRAFTS_KEY) || '[]');
    } catch {
      return [];
    }
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const elapsedTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setRecording(false);
    setElapsed(0);
    setCountdown(null);
  }, []);

  const startCamera = useCallback(async (mode: 'user' | 'environment') => {
    setCamError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode },
        audio: true,
      });
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch {
      try {
        const videoOnly = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: mode },
          audio: false,
        });
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = videoOnly;
        if (videoRef.current) {
          videoRef.current.srcObject = videoOnly;
          videoRef.current.play().catch(() => {});
        }
      } catch {
        setCamError('Camera access denied. Allow camera permission or use Upload.');
      }
    }
  }, []);

  useEffect(() => {
    if (studioMode === 'camera') {
      startCamera(facing);
    } else {
      stopCamera();
    }
    return () => {
      if (studioMode === 'camera') stopCamera();
    };
  }, [studioMode, facing, startCamera, stopCamera]);

  const openUploadWithDraft = (draft: UploadInitialDraft) => {
    stopCamera();
    setInitialDraft(draft);
    setStudioMode('upload');
  };

  const takePhoto = () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth) {
      toast('Camera not ready yet');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const activeCss = combineCssFilters(filter, beautify.filter);
    if (activeCss !== 'none') ctx.filter = activeCss;
    if (facing === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `vidvibe-${Date.now()}.jpg`, { type: 'image/jpeg' });
        openUploadWithDraft({
          file,
          kind: 'image',
          filter: 'none', // filter already baked into photo
          music,
          speed: 1,
        });
      },
      'image/jpeg',
      0.9
    );
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) {
      toast('Camera not ready yet');
      return;
    }
    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : MediaRecorder.isTypeSupported('video/mp4')
      ? 'video/mp4'
      : '';
    try {
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || 'video/webm';
        const ext = type.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunksRef.current, { type });
        if (blob.size > 0) {
          const file = new File([blob], `vidvibe-${Date.now()}.${ext}`, { type });
          openUploadWithDraft({
            file,
            kind: 'video',
            filter: combineCssFilters(filter, beautify.filter),
            music,
            speed,
          });
        }
      };
      recorder.start();
      setRecording(true);
      setElapsed(0);
      const started = Date.now();
      elapsedTimerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - started) / 1000);
        setElapsed(sec);
        if (sec >= MAX_RECORD_SEC) {
          if (elapsedTimerRef.current !== null) {
            window.clearInterval(elapsedTimerRef.current);
            elapsedTimerRef.current = null;
          }
          if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
        }
      }, 250);
    } catch {
      toast('Recording is not supported in this browser.');
    }
  };

  const stopRecording = () => {
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleShutter = () => {
    if (recording) {
      stopRecording();
      return;
    }
    if (countdown !== null) return;
    const execute = () => {
      if (captureKind === 'photo') takePhoto();
      else startRecording();
    };
    if (timerSec > 0) {
      let left = timerSec;
      setCountdown(left);
      countdownTimerRef.current = window.setInterval(() => {
        left -= 1;
        if (left <= 0) {
          if (countdownTimerRef.current !== null) {
            window.clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          setCountdown(null);
          execute();
        } else {
          setCountdown(left);
        }
      }, 1000);
    } else {
      execute();
    }
  };

  const handleGalleryFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    openUploadWithDraft({
      file,
      kind: isImage ? 'image' : 'video',
      filter,
      music,
      speed,
    });
  };

  const saveDraft = (d: SavedDraftMeta) => {
    const next = [d, ...drafts].slice(0, 20);
    setDrafts(next);
    try {
      localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    toast('Saved to drafts');
  };

  const deleteDraft = (id: string) => {
    const next = drafts.filter((x) => x.id !== id);
    setDrafts(next);
    try {
      localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const filteredTemplates =
    templateGroup === 'For You'
      ? TEMPLATES
      : TEMPLATES.filter((t) => t.group === templateGroup);

  const ringPct = Math.min(100, (elapsed / MAX_RECORD_SEC) * 100);

  // UPLOAD / TIMELINE EDITOR SCREEN
  if (studioMode === 'upload') {
    if (initialDraft?.file) {
      return (
        <VideoEditor
          file={initialDraft.file}
          kind={
            initialDraft.kind ||
            (initialDraft.file.type.startsWith('image/') ? 'image' : 'video')
          }
          initialFilter={initialDraft.filter}
          initialMusic={initialDraft.music}
          initialSpeed={initialDraft.speed}
          onBack={() => setStudioMode('camera')}
          onReplaceFile={(file) =>
            setInitialDraft((prev) => ({
              ...prev,
              file,
              kind: file.type.startsWith('image/') ? 'image' : 'video',
            }))
          }
          onPost={(payload) => {
            onAdd(payload);
            onClose();
          }}
          onSaveDraft={saveDraft}
          signedIn={signedIn}
          onSignIn={onSignIn}
          toast={toast}
        />
      );
    }
    return (
      <div className="absolute inset-0 z-40 flex flex-col bg-[#faf8f5] text-[#1d1b22]">
        <div className="flex items-center gap-2 px-3 py-2 border-b border-[#e9e3d6] bg-white">
          <button
            type="button"
            aria-label="Back to Studio"
            onClick={() => setStudioMode('camera')}
            className="text-2xl leading-none px-2"
          >
            ‹
          </button>
          <span className="font-extrabold text-sm">Post details</span>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="ml-auto p-1.5"
          >
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 min-h-0">
          <UploadView
            key={initialDraft?.file?.name || initialDraft?.text || 'blank'}
            onAdd={(payload) => {
              onAdd(payload);
              onClose();
            }}
            creator={creator}
            initialDraft={initialDraft}
            onSaveDraft={saveDraft}
            signedIn={signedIn}
            onSignIn={onSignIn}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-[#0b0b0e] text-white overflow-hidden">
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleGalleryFile}
        className="sr-only"
      />
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handleGalleryFile}
        className="sr-only"
      />

      {studioMode === 'camera' ? (
        <div className="relative flex-1 min-h-0 bg-black overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            style={{ filter: combineCssFilters(filter, beautify.filter) }}
            className={`w-full h-full object-cover ${facing === 'user' ? 'scale-x-[-1]' : ''}`}
          />
          {beautify.glowOpacity > 0 && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `radial-gradient(circle at 50% 42%, rgba(255,244,232,${beautify.glowOpacity}), transparent 70%)`,
              }}
            />
          )}
          {overlayStyle(overlay) && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={overlayStyle(overlay)!}
            />
          )}

          {camError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#121216] p-8 text-center gap-4">
              <Camera size={40} className="text-amber-500" />
              <p className="text-sm text-white/85">{camError}</p>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="px-5 py-2.5 rounded-full bg-amber-500 text-slate-900 font-extrabold text-sm"
              >
                Upload from gallery
              </button>
            </div>
          )}

          {/* Top Bar: Close + Add Sound Pill */}
          <div className="absolute top-3 inset-x-3 z-10 flex items-center justify-between">
            <button
              type="button"
              aria-label="Close studio"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="w-9 h-9 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center"
            >
              <X size={20} />
            </button>
            <button
              type="button"
              onClick={() => setShowSounds(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/45 backdrop-blur-sm border border-white/20 text-xs font-bold"
            >
              <Music size={13} className="text-amber-400" />
              {music && TRACKS[music] ? TRACKS[music][0] : 'Add sound'}
            </button>
            <div className="w-9" />
          </div>

          {/* Recording timer badge */}
          {recording && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600/90 text-xs font-extrabold">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              00:{String(elapsed).padStart(2, '0')}
            </div>
          )}

          {/* Countdown overlay */}
          {countdown !== null && (
            <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none bg-black/25">
              <span className="text-8xl font-extrabold text-white drop-shadow-2xl">
                {countdown}
              </span>
            </div>
          )}

          {/* Right Vertical Controls Rail */}
          <div className="absolute right-3 top-20 z-10 flex flex-col gap-4 items-center">
            <button
              type="button"
              aria-label="Flip camera"
              onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
              className="flex flex-col items-center gap-1 text-[10px] font-bold drop-shadow"
            >
              <span className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center">
                <RefreshCw size={18} />
              </span>
              Flip
            </button>
            <button
              type="button"
              aria-label="Speed"
              onClick={() =>
                setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])
              }
              className="flex flex-col items-center gap-1 text-[10px] font-bold drop-shadow"
            >
              <span className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-xs">
                {speed}x
              </span>
              Speed
            </button>
            <button
              type="button"
              aria-label="Timer"
              onClick={() =>
                setTimerSec((t) => TIMERS[(TIMERS.indexOf(t) + 1) % TIMERS.length])
              }
              className="flex flex-col items-center gap-1 text-[10px] font-bold drop-shadow"
            >
              <span
                className={`w-10 h-10 rounded-full backdrop-blur-sm flex items-center justify-center ${
                  timerSec > 0 ? 'bg-amber-500 text-slate-900' : 'bg-black/40'
                }`}
              >
                <Timer size={18} />
              </span>
              {timerSec > 0 ? `${timerSec}s` : 'Timer'}
            </button>
            <button
              type="button"
              aria-label="Beautify"
              onClick={() => {
                const idx = BEAUTIFY_PRESETS.findIndex((b) => b.id === beautify.id);
                const next = BEAUTIFY_PRESETS[(idx + 1) % BEAUTIFY_PRESETS.length];
                setBeautify(next);
                toast(`Beautify: ${next.label}`);
              }}
              className="flex flex-col items-center gap-1 text-[10px] font-bold drop-shadow"
            >
              <span
                className={`w-10 h-10 rounded-full backdrop-blur-sm flex items-center justify-center ${
                  beautify.id !== 'off' ? 'bg-amber-500 text-slate-900' : 'bg-black/40'
                }`}
              >
                <Wand2 size={18} />
              </span>
              {beautify.id !== 'off' ? beautify.label : 'Beautify'}
            </button>
            <button
              type="button"
              aria-label="Effects"
              onClick={() => setShowFilters((x) => !x)}
              className="flex flex-col items-center gap-1 text-[10px] font-bold drop-shadow"
            >
              <span
                className={`w-10 h-10 rounded-full backdrop-blur-sm flex items-center justify-center ${
                  showFilters || filter !== 'none' || overlay !== 'none'
                    ? 'bg-amber-500 text-slate-900'
                    : 'bg-black/40'
                }`}
              >
                <Sparkles size={18} />
              </span>
              Effects
            </button>
          </div>

          {/* Effects & Filter Strip (over camera) */}
          {showFilters && (
            <div className="absolute bottom-32 inset-x-0 z-10 px-3">
              <div className="bg-black/55 backdrop-blur-md rounded-2xl p-2 space-y-2">
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {LIVE_EFFECTS.filter((e) => e.overlay || e.id === 'none').map((eff) => (
                    <button
                      key={eff.id}
                      type="button"
                      onClick={() => {
                        setOverlay(eff.overlay || 'none');
                        if (eff.id === 'none') setFilter('none');
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                        overlay === (eff.overlay || 'none') && (eff.overlay || eff.id === 'none')
                          ? 'bg-emerald-800 text-white'
                          : 'bg-white/15 text-white'
                      }`}
                    >
                      {eff.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar">
                  {FILTERS.map(([css, label]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setFilter(css)}
                      className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition ${
                        filter === css
                          ? 'bg-amber-500 text-slate-900'
                          : 'bg-white/15 text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Shutter + Photo/Video Controls */}
          <div className="absolute bottom-3 inset-x-0 z-10 flex flex-col items-center gap-3">
            <div className="flex gap-4 text-xs font-extrabold tracking-wide">
              <button
                type="button"
                onClick={() => setCaptureKind('photo')}
                className={captureKind === 'photo' ? 'text-amber-400' : 'text-white/60'}
              >
                PHOTO
              </button>
              <button
                type="button"
                onClick={() => setCaptureKind('video')}
                className={captureKind === 'video' ? 'text-amber-400' : 'text-white/60'}
              >
                VIDEO
              </button>
            </div>

            <div className="w-full px-8 flex items-center justify-between">
              <button
                type="button"
                aria-label="Toggle filters"
                onClick={() => setShowFilters((x) => !x)}
                className="flex flex-col items-center gap-1 text-[10px] font-bold"
              >
                <span className="w-11 h-11 rounded-2xl bg-black/45 border border-white/25 backdrop-blur-sm flex items-center justify-center">
                  <Sparkles size={18} className="text-amber-400" />
                </span>
                Effects
              </button>

              <button
                type="button"
                aria-label={recording ? 'Stop recording' : captureKind === 'photo' ? 'Take photo' : 'Start recording'}
                onClick={handleShutter}
                className="relative w-20 h-20 rounded-full flex items-center justify-center"
                style={{
                  background: recording
                    ? `conic-gradient(#ff2d55 ${ringPct}%, rgba(255,255,255,.25) 0)`
                    : 'rgba(255,255,255,.25)',
                }}
              >
                <span
                  className={`transition-all ${
                    recording
                      ? 'w-7 h-7 rounded-md bg-red-600'
                      : captureKind === 'photo'
                      ? 'w-16 h-16 rounded-full bg-white border-4 border-black/20'
                      : 'w-16 h-16 rounded-full bg-gradient-to-br from-[#ff2d55] to-[#e11d48] border-4 border-white'
                  }`}
                />
              </button>

              <button
                type="button"
                aria-label="Upload from gallery"
                onClick={() => galleryInputRef.current?.click()}
                className="flex flex-col items-center gap-1 text-[10px] font-bold"
              >
                <span className="w-11 h-11 rounded-2xl bg-black/45 border border-white/25 backdrop-blur-sm flex items-center justify-center">
                  <Upload size={18} />
                </span>
                Upload
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* CREATE STUDIO VIEW (matching user's screenshot!) */
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3 pb-4 space-y-5 bg-gradient-to-b from-[#17171b] via-[#0d0d10] to-[#08080a]">
          {/* Header: X + CREATE */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Close studio"
              onClick={onClose}
              className="p-1.5"
            >
              <X size={24} />
            </button>
            <h2 className="text-xl font-extrabold tracking-[0.14em]">CREATE</h2>
            <div className="w-9" />
          </div>

          {/* 4 Quick Tools Row */}
          <div className="grid grid-cols-4 gap-2 text-center pt-1">
            {[
              ['Photo editor', ImageIcon, () => photoInputRef.current?.click()],
              ['Filters', SlidersHorizontal, () => { setShowFilters(true); setStudioMode('camera'); }],
              ['Text post', Type, () => openUploadWithDraft({ text: 'Hello!', filter: 'none', music })],
              ['Sound', Music, () => setShowSounds(true)],
            ].map(([label, IconComp, action]) => {
              const Icon = IconComp as typeof ImageIcon;
              return (
                <button
                  key={label as string}
                  type="button"
                  onClick={action as () => void}
                  className="flex flex-col items-center gap-1.5 text-[11px] font-semibold text-white/90"
                >
                  <span className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center">
                    <Icon size={20} />
                  </span>
                  <span className="leading-tight">{label as string}</span>
                </button>
              );
            })}
          </div>

          {/* Big + New video & Drafts row */}
          <div className="grid grid-cols-[1fr_92px] gap-3">
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="rounded-2xl bg-gradient-to-br from-[#fff9f2] via-[#f7efe6] to-[#e9f5f0] text-[#111] py-5 px-4 flex flex-col items-center justify-center gap-1.5 font-extrabold shadow-lg active:scale-[0.98] transition"
            >
              <span className="w-7 h-7 rounded-full bg-[#111] text-white flex items-center justify-center">
                <Plus size={18} strokeWidth={3} />
              </span>
              <span className="text-base">New video</span>
            </button>
            <button
              type="button"
              onClick={() => setShowDrafts(true)}
              className="rounded-2xl bg-[#1f1f24] border border-white/10 py-5 px-2 flex flex-col items-center justify-center gap-1.5 font-bold text-white/90"
            >
              <Archive size={22} />
              <span className="text-xs">Drafts{drafts.length ? ` (${drafts.length})` : ''}</span>
            </button>
          </div>

          {/* Templates Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Templates</h3>
            </div>
            <div className="flex gap-4 overflow-x-auto no-scrollbar border-b border-white/10 pb-2 text-sm font-bold">
              {TEMPLATE_GROUPS.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setTemplateGroup(grp)}
                  className={`relative whitespace-nowrap pb-1 transition ${
                    templateGroup === grp ? 'text-white' : 'text-white/50'
                  }`}
                >
                  {grp}
                  {templateGroup === grp && (
                    <span className="absolute inset-x-0 -bottom-2 h-0.5 bg-amber-400 rounded-full" />
                  )}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 pb-2">
              {filteredTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() =>
                    openUploadWithDraft({
                      filter: tpl.filter,
                      music: tpl.music,
                      text: tpl.text,
                      textStyle: tpl.textStyle,
                      cat: tpl.cat,
                    })
                  }
                  className="text-left group"
                >
                  <div className="relative w-full aspect-[9/14] rounded-2xl overflow-hidden bg-[#18181d] border border-white/10">
                    <img
                      src={tpl.image}
                      alt={tpl.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      style={{ filter: tpl.filter }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/15" />
                    <div className="absolute inset-x-2 top-1/4 text-center pointer-events-none">
                      <span
                        className="inline-block px-2 py-0.5 rounded-lg text-xs font-bold"
                        style={{
                          color: tpl.textStyle.color || '#fff',
                          background:
                            tpl.textStyle.back && tpl.textStyle.back !== 'none'
                              ? tpl.textStyle.back
                              : 'transparent',
                        }}
                      >
                        {tpl.text}
                      </span>
                    </div>
                    <span className="absolute right-2 bottom-2 w-7 h-7 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center">
                      <Music size={13} className="text-amber-400" />
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold truncate">{tpl.title}</p>
                  <p className="text-[11px] text-white/50 truncate">{tpl.meta}</p>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Bottom LIVE | CAMERA | CREATE Switcher */}
      <div className="flex items-center justify-center gap-7 py-3 bg-[#08080a] border-t border-white/10 text-xs font-extrabold tracking-widest shrink-0">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onOpenLive();
          }}
          className="text-white/55 hover:text-white"
        >
          LIVE
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('camera')}
          className={studioMode === 'camera' ? 'text-white' : 'text-white/45'}
        >
          CAMERA
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('create')}
          className={studioMode === 'create' ? 'text-white' : 'text-white/45'}
        >
          CREATE
        </button>
      </div>

      {/* Sound Picker Sheet */}
      {showSounds && (
        <div
          className="absolute inset-0 z-50 flex flex-col justify-end bg-black/60"
          onClick={() => setShowSounds(false)}
        >
          <div
            className="max-h-[60%] flex flex-col rounded-t-3xl bg-[#18181d] text-white p-4 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h3 className="font-extrabold">Select sound</h3>
              <button aria-label="Close" onClick={() => setShowSounds(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMusic('');
                  setShowSounds(false);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold ${
                  !music ? 'bg-amber-500 text-slate-900' : 'hover:bg-white/10'
                }`}
              >
                No added music
              </button>
              {Object.entries(TRACKS).map(([id, [label]]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMusic(id);
                    setShowSounds(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 ${
                    music === id ? 'bg-amber-500 text-slate-900' : 'hover:bg-white/10'
                  }`}
                >
                  <Music size={14} /> {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Drafts Sheet */}
      {showDrafts && (
        <div
          className="absolute inset-0 z-50 flex flex-col justify-end bg-black/60"
          onClick={() => setShowDrafts(false)}
        >
          <div
            className="max-h-[60%] flex flex-col rounded-t-3xl bg-[#18181d] text-white p-4 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h3 className="font-extrabold">Drafts</h3>
              <button aria-label="Close" onClick={() => setShowDrafts(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {!drafts.length && (
                <p className="text-sm text-white/50 py-8 text-center">No drafts saved yet.</p>
              )}
              {drafts.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-white/10"
                >
                  <button
                    type="button"
                    className="flex-1 text-left min-w-0"
                    onClick={() => {
                      setShowDrafts(false);
                      openUploadWithDraft({
                        filter: d.filter,
                        music: d.music,
                        text: d.text,
                        cat: d.cat,
                        caption: d.caption,
                      });
                    }}
                  >
                    <p className="font-bold text-sm truncate">
                      {d.caption || d.text || 'Untitled draft'}
                    </p>
                    <p className="text-xs text-white/50">
                      {new Date(d.savedAt).toLocaleDateString()}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteDraft(d.id)}
                    className="text-xs text-amber-400 font-bold"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
