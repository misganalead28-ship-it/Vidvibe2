import { useRef, useState, type ChangeEvent } from 'react';
import { AtSign, Hash, PlusSquare } from 'lucide-react';
import { TRACKS, trackUrl } from '../music';
import type { MediaKind, PostCategory, PublishPayload, TextStyle } from '../types';
import { DEFAULT_TEXT_LOOK, FONTS, TEXT_COLORS, TextLayer } from './TextLayer';

const MAX_MB = 100;
const FIELD =
  'w-full mt-2 rounded-2xl p-3 text-base focus:outline-none';

export const FILTERS: [string, string][] = [
  ['none', 'Original'],
  ['grayscale(1)', 'B&W'],
  ['sepia(0.6)', 'Warm'],
  ['saturate(1.8)', 'Vivid'],
  ['brightness(1.2)', 'Bright'],
  ['hue-rotate(15deg) saturate(1.2)', 'Cool'],
  ['sepia(0.4) contrast(1.2) saturate(0.8)', 'Vintage'],
  ['contrast(1.4)', 'Contrast'],
  ['contrast(1.15) saturate(1.35) brightness(0.95)', 'Film'],
  ['brightness(1.15) contrast(0.85) saturate(1.2)', 'Dreamy'],
  ['grayscale(1) contrast(1.4)', 'Noir'],
  ['sepia(0.3) saturate(1.6) brightness(1.05)', 'Golden'],
  ['hue-rotate(-15deg) saturate(1.3)', 'Rose'],
  ['hue-rotate(30deg) brightness(1.05)', 'Ocean'],
  ['saturate(0.6) contrast(1.1)', 'Matte'],
  ['brightness(0.8) contrast(1.25)', 'Night'],
  ['saturate(2.2) contrast(1.1)', 'Pop'],
  ['sepia(1)', 'Sepia'],
];

interface DraftState {
  textStyle: TextStyle;
  duration: number;
  start: number;
  end: number;
  speed: number;
  text: string;
  music: string;
  musicFile: File | null;
  mute: boolean;
  filter: string;
  file: File | null;
  kind: MediaKind;
  url: string;
  caption: string;
  cat: PostCategory;
  contact: string;
}

const EMPTY: DraftState = {
  textStyle: {},
  duration: 0,
  start: 0,
  end: 0,
  speed: 1,
  text: '',
  music: '',
  musicFile: null,
  mute: false,
  filter: 'none',
  file: null,
  kind: 'video',
  url: '',
  caption: '',
  cat: 'News',
  contact: '',
};

export interface UploadInitialDraft {
  file?: File | null;
  kind?: MediaKind;
  filter?: string;
  music?: string;
  speed?: number;
  text?: string;
  textStyle?: TextStyle;
  cat?: PostCategory;
  caption?: string;
}

export interface SavedDraftMeta {
  id: string;
  caption: string;
  text: string;
  filter: string;
  music: string;
  cat: PostCategory;
  savedAt: number;
}

interface UploadViewProps {
  onAdd: (payload: PublishPayload) => void;
  creator: string;
  initialDraft?: UploadInitialDraft | null;
  onSaveDraft?: (draft: SavedDraftMeta) => void;
  signedIn?: boolean;
  onSignIn?: () => void;
}

export function UploadView({
  onAdd,
  creator: _creator,
  initialDraft,
  onSaveDraft,
  signedIn = true,
  onSignIn,
}: UploadViewProps) {
  const [f, setF] = useState<DraftState>(() => {
    if (!initialDraft) return EMPTY;
    const file = initialDraft.file || null;
    return {
      ...EMPTY,
      file,
      kind: initialDraft.kind || (file?.type.startsWith('image/') ? 'image' : 'video'),
      url: file ? URL.createObjectURL(file) : '',
      filter: initialDraft.filter || 'none',
      music: initialDraft.music || '',
      speed: initialDraft.speed || 1,
      text: initialDraft.text || '',
      textStyle: initialDraft.textStyle || {},
      cat: initialDraft.cat || 'News',
      caption: initialDraft.caption || '',
    };
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const captionRef = useRef<HTMLTextAreaElement | null>(null);

  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isImage =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|gif|webp|bmp|avif|heic|heif)$/i.test(file.name);
    const isVideo =
      file.type.startsWith('video/') ||
      /\.(mp4|mov|webm|m4v|3gp|3g2|mkv|avi|wmv|flv|mpe?g|ts|ogv)$/i.test(file.name);
    if (!isImage && !isVideo) {
      setError('Choose a photo or a video file.');
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setError(`That file is over ${MAX_MB} MB. Choose a smaller one.`);
      return;
    }
    setError('');
    setF((p) => ({
      ...p,
      duration: 0,
      start: 0,
      end: 0,
      file,
      kind: isImage ? 'image' : 'video',
      url: URL.createObjectURL(file),
    }));
  };

  const insertToken = (token: string) => {
    setF((p) => {
      const next =
        p.caption && !/\s$/.test(p.caption) ? `${p.caption} ${token}` : `${p.caption}${token}`;
      return { ...p, caption: next.slice(0, 140) };
    });
    window.requestAnimationFrame(() => captionRef.current?.focus());
  };

  const submit = () => {
    if (busy) return;
    if (!signedIn) {
      onSignIn?.();
      return;
    }
    if (!f.file) {
      setError('Choose a photo or video first.');
      return;
    }
    if (f.music === 'own' && !(f.musicFile && f.musicFile.size <= 10 * 1024 * 1024)) {
      setError('Choose an audio file under 10 MB.');
      return;
    }
    const contact = f.cat === 'Market' ? f.contact.trim() : '';
    const isPhone = /^\+?[\d\s-]{9,}$/.test(contact);

    setBusy(true);
    setError('');
    try {
      onAdd({
        textStyle: f.textStyle,
        start: f.start,
        end: f.end < f.duration ? f.end : 0,
        speed: f.speed,
        text: f.text.trim(),
        music: f.music === 'own' ? '' : f.music,
        musicFile: f.musicFile,
        mute: f.mute,
        filter: f.filter,
        file: f.file,
        kind: f.kind,
        cat: f.cat,
        caption: f.caption.trim(),
        phone: isPhone ? contact : '',
      });
      setF(EMPTY);
    } catch (err) {
      const e = err as { code?: string; message?: string };
      setError('Upload failed: ' + (e.code || e.message || 'Unknown error'));
    }
    setBusy(false);
  };

  const look = { ...DEFAULT_TEXT_LOOK, ...f.textStyle };
  const updateStyle = (key: keyof TextStyle, value: string | number) =>
    setF((p) => ({
      ...p,
      textStyle: { ...DEFAULT_TEXT_LOOK, ...p.textStyle, [key]: value },
    }));

  return (
    <div className="h-full overflow-y-auto p-5 space-y-4">
      <h2 className="text-2xl font-extrabold">New post</h2>

      <label className="block cursor-pointer rounded-3xl border-2 border-dashed border-emerald-600 bg-emerald-900/30 p-5 text-center">
        <PlusSquare className="mx-auto mb-2 text-amber-500" size={36} />
        <span className="font-bold">{f.file ? 'Change file' : 'Choose a photo or video'}</span>
        <span className="block text-xs text-slate-400 mt-1 break-all">
          {f.file
            ? `${f.file.name} (${(f.file.size / 1048576).toFixed(1)} MB)`
            : `Up to ${MAX_MB} MB`}
        </span>
        <input
          type="file"
          accept="image/*,video/*,.mp4,.mov,.webm,.m4v,.3gp,.3g2,.mkv,.avi,.wmv,.flv,.mpg,.mpeg,.ts,.ogv,.heic,.heif"
          onChange={pick}
          className="sr-only"
        />
      </label>

      <div className="relative">
        {f.url && f.kind === 'video' && (
          <video
            key={f.url}
            src={f.url}
            controls
            playsInline
            muted={f.mute}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              const t = el.duration;
              if (Number.isFinite(t)) setF((p) => ({ ...p, duration: t, end: t }));
              el.playbackRate = f.speed;
            }}
            onPlay={(e) => {
              const el = e.currentTarget;
              el.playbackRate = f.speed;
              if (el.currentTime < f.start || (f.end && el.currentTime >= f.end)) {
                el.currentTime = f.start;
              }
            }}
            onTimeUpdate={(e) => {
              if (f.end && e.currentTarget.currentTime >= f.end) e.currentTarget.pause();
            }}
            onError={() =>
              setError('This device can’t play this video format. MP4 works best.')
            }
            style={{ filter: f.filter }}
            className="w-full h-56 rounded-2xl bg-black"
          />
        )}
        {f.url && f.kind === 'image' && (
          <img
            key={f.url}
            src={f.url}
            alt="Preview"
            onError={() =>
              setError('This device can’t show this photo format. JPG or PNG works best.')
            }
            style={{ filter: f.filter }}
            className="w-full h-56 object-contain rounded-2xl bg-black"
          />
        )}
        {f.url && <TextLayer text={f.text} look={f.textStyle} />}
      </div>

      {f.url && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {FILTERS.map(([css, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => setF((p) => ({ ...p, filter: css }))}
              className={`px-3 py-2 rounded-full text-sm shrink-0 ${
                f.filter === css
                  ? 'bg-amber-500 text-slate-900 font-bold'
                  : 'bg-slate-800 text-[#1d1b22]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {f.url && (
        <div className="space-y-2 rounded-2xl bg-slate-800 p-3 text-sm">
          <p className="font-bold">Editor</p>
          {f.kind === 'video' && f.duration > 1 && (
            <>
              <label className="block">
                Start: {f.start.toFixed(1)}s
                <input
                  type="range"
                  min={0}
                  max={f.duration}
                  step={0.1}
                  value={f.start}
                  onChange={(e) =>
                    setF((p) => ({
                      ...p,
                      start: Math.max(0, Math.min(Number(e.target.value), p.end - 1)),
                    }))
                  }
                  className="w-full"
                />
              </label>
              <label className="block">
                End: {f.end.toFixed(1)}s
                <input
                  type="range"
                  min={0}
                  max={f.duration}
                  step={0.1}
                  value={f.end}
                  onChange={(e) =>
                    setF((p) => ({
                      ...p,
                      end: Math.min(p.duration, Math.max(Number(e.target.value), p.start + 1)),
                    }))
                  }
                  className="w-full"
                />
              </label>
            </>
          )}
          {f.kind === 'video' && (
            <label className="block">
              Speed
              <select
                value={f.speed}
                onChange={(e) => setF((p) => ({ ...p, speed: Number(e.target.value) }))}
                className={FIELD}
              >
                {[0.5, 1, 1.5, 2].map((x) => (
                  <option key={x} value={x}>
                    {x}x
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block font-bold">
            Write on your post
            <textarea
              rows={2}
              maxLength={120}
              value={f.text}
              onChange={(e) => setF((p) => ({ ...p, text: e.target.value }))}
              className={FIELD}
            />
          </label>
          {f.text && (
            <>
              <div className="flex gap-2 overflow-x-auto no-scrollbar">
                {Object.keys(FONTS).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => updateStyle('font', k)}
                    style={{ fontFamily: FONTS[k] }}
                    className={`px-3 py-1 rounded-full whitespace-nowrap ${
                      look.font === k
                        ? 'bg-amber-500 text-slate-900 font-bold'
                        : 'bg-white border border-slate-700'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 items-center flex-wrap">
                <span>Color</span>
                {TEXT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={'Text color ' + c}
                    onClick={() => updateStyle('color', c)}
                    className={`w-7 h-7 rounded-full border-2 ${
                      look.color === c ? 'border-amber-500 scale-110' : 'border-slate-700'
                    }`}
                    style={{ background: c }}
                  />
                ))}
              </div>
              {(
                [
                  [
                    'back',
                    'Background',
                    [
                      ['none', 'None'],
                      ['rgba(0,0,0,.6)', 'Dark'],
                      ['rgba(255,255,255,.85)', 'Light'],
                      ['#d4af67', 'Gold'],
                      ['#ff2d55', 'Red'],
                    ],
                  ],
                  [
                    'effect',
                    'Effect',
                    [
                      ['shadow', 'Shadow'],
                      ['neon', 'Neon'],
                      ['outline', 'Outline'],
                      ['plain', 'Plain'],
                    ],
                  ],
                  [
                    'place',
                    'Position',
                    [
                      ['12%', 'Top'],
                      ['40%', 'Middle'],
                      ['60%', 'Bottom'],
                    ],
                  ],
                ] as const
              ).map(([key, title, options]) => (
                <div key={key} className="flex gap-2 items-center overflow-x-auto no-scrollbar">
                  <span className="shrink-0">{title}</span>
                  {options.map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => updateStyle(key, value)}
                      className={`px-3 py-1 rounded-full whitespace-nowrap ${
                        look[key] === value
                          ? 'bg-amber-500 text-slate-900 font-bold'
                          : 'bg-white border border-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ))}
              <label className="block">
                Size
                <input
                  type="range"
                  min={16}
                  max={56}
                  value={look.size}
                  onChange={(e) => updateStyle('size', Number(e.target.value))}
                  className="w-full"
                />
              </label>
            </>
          )}
        </div>
      )}

      <div className="space-y-2">
        <label className="block text-sm font-semibold">
          Sound
          <select
            value={f.music}
            onChange={(e) => setF((p) => ({ ...p, music: e.target.value, musicFile: null }))}
            className={FIELD}
          >
            <option value="">No added music</option>
            {Object.entries(TRACKS).map(([id, t]) => (
              <option key={id} value={id}>
                {t[0]}
              </option>
            ))}
            <option value="own">My own audio file</option>
          </select>
        </label>
        {TRACKS[f.music] && (
          <audio key={f.music} src={trackUrl(f.music)} controls loop className="w-full" />
        )}
        {f.music === 'own' && (
          <input
            type="file"
            accept="audio/*"
            onChange={(e) =>
              setF((p) => ({ ...p, musicFile: e.target.files?.[0] || null }))
            }
            className={FIELD}
          />
        )}
        {f.kind === 'video' && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.mute}
              onChange={(e) => setF((p) => ({ ...p, mute: e.target.checked }))}
            />
            Turn off the video’s original sound
          </label>
        )}
      </div>

      <div className="space-y-2">
        <label className="block text-sm font-semibold">
          Caption, #hashtags and @mentions (optional)
          <textarea
            ref={captionRef}
            rows={2}
            maxLength={140}
            value={f.caption}
            onChange={(e) => setF((p) => ({ ...p, caption: e.target.value }))}
            placeholder="Optional — post directly or add #tags / @mentions"
            className={FIELD}
          />
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => insertToken('#')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold"
          >
            <Hash size={14} /> Hashtags
          </button>
          <button
            type="button"
            onClick={() => insertToken('@')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold"
          >
            <AtSign size={14} /> Mention
          </button>
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          checked={f.cat === 'Market'}
          onChange={(e) =>
            setF((p) => ({ ...p, cat: e.target.checked ? 'Market' : 'News' }))
          }
        />
        Sell this in VidVibe Shop
      </label>

      {f.cat === 'Market' && (
        <label className="block text-sm font-semibold">
          Phone number or business name (optional)
          <input
            value={f.contact}
            onChange={(e) => setF((p) => ({ ...p, contact: e.target.value }))}
            placeholder="09... or business name"
            className={FIELD}
          />
        </label>
      )}

      {error && (
        <p role="alert" className="text-amber-400 text-sm font-semibold">
          {error}
        </p>
      )}

      <div className="flex gap-2">
        {onSaveDraft && (
          <button
            type="button"
            onClick={() =>
              onSaveDraft({
                id: String(Date.now()),
                caption: f.caption.trim(),
                text: f.text.trim(),
                filter: f.filter,
                music: f.music === 'own' ? '' : f.music,
                cat: f.cat,
                savedAt: Date.now(),
              })
            }
            className="px-4 py-4 rounded-2xl bg-slate-800 border border-slate-700 font-bold text-sm shrink-0"
          >
            Draft
          </button>
        )}
        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="flex-1 py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-900 font-extrabold shadow-lg disabled:opacity-60"
        >
          {busy ? 'Uploading...' : !signedIn ? 'Sign in to Post' : 'Post'}
        </button>
      </div>
    </div>
  );
}
