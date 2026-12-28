import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bookmark, Heart, Loader2, MessageCircle, Play, RefreshCw, Send, Share2, X } from 'lucide-react';
import { trackUrl } from '../music';
import * as cloud from '../cloud';
import type { FeedPost } from '../types';
import { TextLayer } from './TextLayer';
import Market from './Market';
import { maskContactText } from '../contactMask';

const CLOUDINARY_VIDEO_TRANSFORM = 'f_mp4,vc_h264,q_auto:eco,w_720,ac_aac';
const CLOUDINARY_POSTER_TRANSFORM = 'so_0,f_jpg,q_auto:eco,w_720';

function optimizeVideoSrc(src: string): string {
  if (!src) return src;
  if (src.includes('res.cloudinary.com') && src.includes('/video/upload/')) {
    if (src.includes(`/video/upload/${CLOUDINARY_VIDEO_TRANSFORM}/`)) return src;
    let replaced = src;
    if (src.includes('/video/upload/f_mp4,vc_h264,q_auto/')) {
      replaced = src.replace(
        '/video/upload/f_mp4,vc_h264,q_auto/',
        `/video/upload/${CLOUDINARY_VIDEO_TRANSFORM}/`
      );
    } else if (/\/video\/upload\/v\d+\//.test(src)) {
      replaced = src.replace('/video/upload/', `/video/upload/${CLOUDINARY_VIDEO_TRANSFORM}/`);
    }
    return replaced.replace(/\.(mov|webm|m4v)(\?.*)?$/i, '.mp4$2');
  }
  if (src.includes('ik.imagekit.io') && !/[?&](tr|ik-s)=/.test(src)) {
    const sep = src.includes('?') ? '&' : '?';
    return `${src}${sep}tr=w-720,q-65,f-mp4`;
  }
  return src;
}

function getVideoPoster(src: string): string | undefined {
  if (!src) return undefined;
  if (src.includes('res.cloudinary.com') && src.includes('/video/upload/')) {
    let withTransform: string;
    if (src.includes(`/video/upload/${CLOUDINARY_VIDEO_TRANSFORM}/`)) {
      withTransform = src.replace(
        `/video/upload/${CLOUDINARY_VIDEO_TRANSFORM}/`,
        `/video/upload/${CLOUDINARY_POSTER_TRANSFORM}/`
      );
    } else if (src.includes('/video/upload/f_mp4,vc_h264,q_auto/')) {
      withTransform = src.replace(
        '/video/upload/f_mp4,vc_h264,q_auto/',
        `/video/upload/${CLOUDINARY_POSTER_TRANSFORM}/`
      );
    } else if (/\/video\/upload\/v\d+\//.test(src)) {
      withTransform = src.replace('/video/upload/', `/video/upload/${CLOUDINARY_POSTER_TRANSFORM}/`);
    } else {
      return undefined;
    }
    return withTransform.replace(/\.(mp4|mov|webm|m4v)(\?.*)?$/i, '.jpg$2');
  }
  if (src.includes('ik.imagekit.io') && !/[?&]ik-s=/.test(src)) {
    const base = src.split('?')[0].replace(/\/$/, '');
    return `${base}/ik-thumbnail.jpg?tr=so-0,w-720,q-60`;
  }
  return undefined;
}

interface ActionProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
  text: string | number;
}

function Action({ label, onClick, children, text }: ActionProps) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className="flex flex-col items-center gap-1 text-xs font-semibold text-white drop-shadow-lg"
    >
      <span className="p-3 rounded-full glass">{children}</span>
      {text}
    </button>
  );
}

interface SlideProps {
  slotKey: string;
  isCurrent: boolean;
  isNext: boolean;
  near: boolean;
  onProfile: (uid: string) => void;
  onTag: (tag: string) => void;
  saved: boolean;
  onSave: (id: string) => void;
  following: boolean;
  onFollow: (uid: string, alreadyFollowing: boolean) => void;
  v: FeedPost;
  active: boolean;
  onLike: (id: string) => void;
  onComments: (id: string) => void;
  onShare: (v: FeedPost) => void;
  isAdmin?: boolean;
}

const Slide = memo(function Slide({
  slotKey,
  isCurrent,
  isNext,
  near,
  onProfile,
  onTag,
  saved,
  onSave,
  following,
  onFollow,
  v,
  active,
  onLike,
  onComments,
  onShare,
  isAdmin = false,
}: SlideProps) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const seekRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const autoRetriesRef = useRef(0);
  const silentRef = useRef(false);
  const userPausedRef = useRef(false);

  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(v.kind !== 'image');
  const [failed, setFailed] = useState(false);
  const [useRawSrc, setUseRawSrc] = useState(false);
  const [burst, setBurst] = useState(false);

  const optimizedSrc = useMemo(
    () => (v.kind === 'image' ? v.src : optimizeVideoSrc(v.src)),
    [v.kind, v.src]
  );
  const videoSrc = useRawSrc ? v.src : optimizedSrc;
  const poster = useMemo(() => (v.kind === 'image' ? undefined : getVideoPoster(v.src)), [v.kind, v.src]);

  useEffect(() => {
    setFailed(false);
    setUseRawSrc(false);
    setLoading(v.kind !== 'image');
    autoRetriesRef.current = 0;
    if (seekRef.current) seekRef.current.value = '0';
  }, [v.src, v.kind]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
    };
  }, []);

  const attemptPlay = (el: HTMLVideoElement) => {
    el.muted = silentRef.current ? true : !!v.mute;
    const p = el.play();
    if (!p || typeof p.catch !== 'function') return;
    p.catch((err: unknown) => {
      const name = (err as { name?: string })?.name;
      if (name === 'AbortError') return;
      if (!el.muted) {
        silentRef.current = true;
        el.muted = true;
        el.play().catch((err2: unknown) => {
          const n2 = (err2 as { name?: string })?.name;
          if (n2 !== 'AbortError') setPaused(true);
        });
      } else {
        setPaused(true);
      }
    });
  };

  const retryMedia = () => {
    const el = ref.current;
    setFailed(false);
    setLoading(true);
    setPaused(false);
    userPausedRef.current = false;
    if (el) {
      el.load();
      if (active) attemptPlay(el);
    }
  };

  const tap = () => {
    if (silentRef.current) {
      silentRef.current = false;
      const el = ref.current;
      if (el) el.muted = !!v.mute;
      return;
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
      if (!v.liked) onLike(v.id);
      setBurst(true);
      window.setTimeout(() => setBurst(false), 700);
    } else {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (v.kind !== 'image') {
          setPaused((x) => {
            const next = !x;
            userPausedRef.current = next;
            return next;
          });
        }
      }, 260);
    }
  };

  useEffect(() => {
    if (!active) {
      setPaused(false);
      userPausedRef.current = false;
    }
  }, [active]);

  useEffect(() => {
    const el = ref.current;
    const song = audioRef.current;
    if (!active || paused) {
      el?.pause();
      song?.pause();
      return;
    }
    if (el) {
      if (el.readyState < 2) setLoading(true);
      attemptPlay(el);
    }
    song?.play().catch(() => {});
    const onVisible = () => {
      if (document.visibilityState === 'visible' && active && !userPausedRef.current && ref.current) {
        attemptPlay(ref.current);
      }
    };
    const unmute = (e: PointerEvent) => {
      if (!active) return;
      if (el && e.target !== el) {
        silentRef.current = false;
        el.muted = !!v.mute;
      }
      song?.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pointerdown', unmute);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pointerdown', unmute);
      song?.pause();
    };
  }, [active, paused, v.mute, v.src]);

  return (
    <section
      data-id={v.id}
      data-slot={slotKey}
      className="relative isolate w-full h-full snap-start bg-black overflow-hidden text-white"
      style={{ contain: 'layout paint style' }}
    >
      {v.kind === 'image' ? (
        <img
          src={v.src}
          alt={v.caption || v.creator}
          loading={near ? 'eager' : 'lazy'}
          decoding="async"
          onClick={tap}
          onLoad={() => {
            setLoading(false);
            setFailed(false);
          }}
          onError={() => {
            setLoading(false);
            setFailed(true);
          }}
          className="w-full h-full object-contain"
          style={{ filter: v.filter || 'none' }}
        />
      ) : near ? (
        <video
          ref={ref}
          src={videoSrc}
          poster={poster}
          loop
          playsInline
          preload={isCurrent || isNext ? 'auto' : 'metadata'}
          onLoadStart={() => {
            if (isCurrent) setLoading(true);
          }}
          onWaiting={() => {
            if (active) setLoading(true);
          }}
          onStalled={() => {
            if (active) setLoading(true);
          }}
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            el.playbackRate = v.speed || 1;
            if (v.start) el.currentTime = v.start;
          }}
          onLoadedData={() => {
            setLoading(false);
            setFailed(false);
          }}
          onCanPlay={(e) => {
            setLoading(false);
            setFailed(false);
            if (active && !userPausedRef.current && e.currentTarget.paused) {
              attemptPlay(e.currentTarget);
            }
          }}
          onPlaying={() => {
            setLoading(false);
            setFailed(false);
            setPaused(false);
          }}
          onError={() => {
            if (autoRetriesRef.current < 1) {
              autoRetriesRef.current += 1;
              if (!useRawSrc && optimizedSrc !== v.src) {
                setUseRawSrc(true);
                return;
              }
              if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
              retryTimerRef.current = window.setTimeout(() => {
                const el = ref.current;
                if (el) {
                  el.load();
                  if (active && !userPausedRef.current) attemptPlay(el);
                }
              }, 1400);
              return;
            }
            setLoading(false);
            setFailed(true);
          }}
          onClick={tap}
          onPlay={(e) => {
            e.currentTarget.playbackRate = v.speed || 1;
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            const a = v.start || 0;
            const b = v.end || el.duration;
            if (v.end && el.currentTime >= b) el.currentTime = a;
            if (el.currentTime < a - 0.5) el.currentTime = a;
            if (seekRef.current && Number.isFinite(b) && b > a) {
              seekRef.current.value = String(((el.currentTime - a) / (b - a)) * 100);
            }
          }}
          className="w-full h-full object-cover"
          style={{ filter: v.filter || 'none' }}
        />
      ) : poster ? (
        <img
          src={poster}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="w-full h-full object-cover"
          style={{ filter: v.filter || 'none' }}
        />
      ) : (
        <div className="w-full h-full bg-black" />
      )}

      {near && <TextLayer text={v.text} look={v.textStyle} />}

      {near && v.music && <audio ref={audioRef} src={trackUrl(v.music)} loop preload="none" />}

      {loading && !failed && active && v.kind !== 'image' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="p-3 rounded-full bg-black/45 backdrop-blur-sm text-amber-400">
            <Loader2 size={28} className="animate-spin" />
          </span>
        </div>
      )}

      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/90 p-8 text-center text-white text-sm">
          <p className="text-white/90">ቪዲዮው አልተከፈተም። ግንኙነትዎን ያረጋግጡ።</p>
          <button
            type="button"
            onClick={retryMedia}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-500 text-slate-900 text-xs font-bold"
          >
            <RefreshCw size={14} />
            <span>እንደገና ሞክር</span>
          </button>
        </div>
      )}

      {paused && !failed && !loading && (
        <Play
          size={64}
          className="absolute top-1/2 left-1/2 -mt-8 -ml-8 pointer-events-none opacity-80 text-white"
          fill="white"
        />
      )}

      {burst && (
        <Heart
          size={110}
          fill="currentColor"
          className="absolute top-1/2 left-1/2 -mt-14 -ml-14 text-red-500 animate-ping pointer-events-none"
        />
      )}

      {near && v.kind !== 'image' && (
        <input
          ref={seekRef}
          type="range"
          aria-label="Seek"
          min={0}
          max={100}
          step={0.1}
          defaultValue={0}
          onChange={(e) => {
            const el = ref.current;
            if (!el) return;
            const a = v.start || 0;
            const b = v.end || el.duration;
            const pct = Number(e.target.value);
            if (Number.isFinite(b) && b > a) {
              el.currentTime = a + ((b - a) * pct) / 100;
            }
          }}
          className="absolute bottom-0 inset-x-0 w-full h-4 z-20 cursor-pointer"
          style={{ accentColor: '#d4af67' }}
        />
      )}

      {near && (
        <div className="absolute right-2 bottom-4 z-10 flex flex-col gap-3 items-center">
          <div className="relative mb-2">
            <div
              role="button"
              tabIndex={0}
              aria-label={'Open profile of ' + v.creator}
              onClick={() => v.uid && onProfile(v.uid)}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && v.uid) onProfile(v.uid);
              }}
              className="cursor-pointer w-12 h-12 rounded-full overflow-hidden border-2 border-white bg-emerald-800 flex items-center justify-center font-bold text-white shadow-lg"
            >
              {v.photo ? (
                <img
                  src={v.photo}
                  alt={v.creator}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                v.creator.charAt(0)
              )}
            </div>
            {v.uid && !v.mine && !following && (
              <button
                aria-label={'Follow ' + v.creator}
                onClick={() => v.uid && onFollow(v.uid, following)}
                className="absolute -bottom-2 left-1/2 -ml-3 w-6 h-6 rounded-full bg-red-600 text-white text-lg font-bold leading-none flex items-center justify-center"
              >
                +
              </button>
            )}
          </div>
          <Action label="Like" onClick={() => onLike(v.id)} text={v.likes}>
            <Heart color="#ff2d55" fill={v.liked ? '#ff2d55' : 'none'} />
          </Action>
          <Action label="Comment" onClick={() => onComments(v.id)} text={v.comments.length}>
            <MessageCircle color="#ffffff" />
          </Action>
          <Action label="Save" onClick={() => onSave(v.id)} text="Save">
            <Bookmark color="#ffd400" fill={saved ? '#ffd400' : 'none'} />
          </Action>
          <Action label="Share" onClick={() => onShare(v)} text="Share">
            <Share2 color="#ffffff" />
          </Action>
        </div>
      )}

      {near && (
        <div className="absolute left-0 bottom-0 right-0 pr-20 p-4 pt-16 bg-gradient-to-t from-black to-transparent pointer-events-none drop-shadow-lg text-white">
          <p className="font-bold">{v.creator}</p>
          {v.caption && (
            <p className="text-sm leading-relaxed break-words">
              {(v.cat === 'Market' && !isAdmin ? maskContactText(v.caption) : v.caption)
                .split(/(#[\p{L}\p{M}\p{N}_]+)/u)
                .map((part, i) =>
                  i % 2 ? (
                    <button
                      key={i}
                      onClick={() => onTag(part)}
                      className="pointer-events-auto font-bold text-amber-400"
                    >
                      {part}
                    </button>
                  ) : (
                    part
                  )
                )}
            </p>
          )}
          {v.cat === 'Market' ? (
            isAdmin && v.phone ? (
              <div className="mt-1 flex items-center gap-2 text-xs text-amber-300 pointer-events-auto">
                <span className="font-semibold">የአስተዳደር እይታ፦</span>
                <a
                  href={`tel:${v.phone.replace(/[^\d+]/g, '')}`}
                  className="underline font-bold tabular-nums"
                >
                  {v.phone}
                </a>
              </div>
            ) : null
          ) : (
            v.phone && <p className="text-xs text-amber-400 mt-1">{v.phone}</p>
          )}
        </div>
      )}
    </section>
  );
});

interface FeedProps {
  onProfile: (uid: string) => void;
  onChat: (uid: string) => void;
  query: string | null;
  setQuery: (q: string | null) => void;
  social: { saved: string[]; follows: string[]; me: cloud.User | null };
  toggle: (key: 'saved' | 'follows', id: string) => void;
  videos: FeedPost[];
  update: (id: string, fn: (v: FeedPost) => FeedPost) => void;
  toast: (msg: string) => void;
  mode: 'following' | 'foryou' | 'shop';
  setMode: (mode: 'following' | 'foryou' | 'shop') => void;
  introActive?: boolean;
  loading?: boolean;
  adminOpenSignal?: number;
}

export function FeedView({
  onProfile,
  onChat,
  query,
  setQuery,
  social,
  toggle,
  videos,
  update,
  toast,
  mode,
  setMode,
  introActive = false,
  loading = false,
  adminOpenSignal = 0,
}: FeedProps) {
  const box = useRef<HTMLDivElement | null>(null);
  const prevModeRef = useRef(mode);
  const [activeSlot, setActiveSlot] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [ranked, setRanked] = useState<string[]>([]);
  const [cycles, setCycles] = useState(2);

  const q = (query || '').trim().toLowerCase();
  const allIds = videos.map((v) => v.id).join();

  useEffect(() => {
    const likedCats = new Set(videos.filter((v) => v.liked).map((v) => v.cat));
    const score = (v: FeedPost) =>
      (v.mine && v.created && Date.now() - v.created < 600000 ? 1e9 : 0) +
      (v.uid && social.follows.includes(v.uid) ? 1000 : 0) +
      (likedCats.has(v.cat) ? 200 : 0) +
      v.likes;
    setRanked([...videos].sort((a, b) => score(b) - score(a)).map((v) => v.id));
  }, [allIds, social.me?.uid]);

  const orderedVideos = useMemo(() => {
    if (!videos.length) return [];
    const byId = new Map(videos.map((v) => [v.id, v]));
    const seen = new Set<string>();
    const out: FeedPost[] = [];
    for (const id of ranked) {
      const item = byId.get(id);
      if (item && !seen.has(id)) {
        seen.add(id);
        out.push(item);
      }
    }
    for (const v of videos) {
      if (!seen.has(v.id)) out.push(v);
    }
    return out;
  }, [videos, ranked]);

  const list = orderedVideos.filter(
    (v) => mode !== 'following' || (!!v.uid && social.follows.includes(v.uid))
  );

  const open = videos.find((v) => v.id === openId);
  const ids = list.map((v) => v.id).join();
  const initialCycles = list.length ? Math.max(2, Math.ceil(4 / list.length)) : 1;

  const displayList: { v: FeedPost; slotKey: string }[] = [];
  if (list.length) {
    const totalCycles = Math.max(cycles, initialCycles);
    for (let c = 0; c < totalCycles; c++) {
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        displayList.push({ v, slotKey: `${v.id}__${c}__${i}` });
      }
    }
  }

  const effectiveActiveSlot =
    activeSlot && displayList.some((x) => x.slotKey === activeSlot)
      ? activeSlot
      : displayList[0]?.slotKey || null;

  useEffect(() => {
    const modeChanged = prevModeRef.current !== mode;
    prevModeRef.current = mode;
    if (modeChanged) {
      const container = box.current;
      if (container && mode !== 'shop') container.scrollTop = 0;
      setCycles(initialCycles);
      setActiveSlot(list.length ? `${list[0].id}__0__0` : null);
    } else {
      setCycles((c) => Math.max(c, initialCycles));
    }
  }, [ids, mode, initialCycles]);

  useEffect(() => {
    const container = box.current;
    if (!container || !displayList.length || mode === 'shop') return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            const slot = (e.target as HTMLElement).dataset.slot;
            if (slot) setActiveSlot(slot);
          }
        }),
      { root: container, threshold: 0.55 }
    );
    container.querySelectorAll('section[data-slot]').forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [displayList.length, ids, mode]);

  const activeSlotIdx = Math.max(
    0,
    displayList.findIndex((x) => x.slotKey === effectiveActiveSlot)
  );

  useEffect(() => {
    if (!list.length) return;
    if (activeSlotIdx >= displayList.length - 2) {
      setCycles((c) => c + 1);
    }
  }, [activeSlotIdx, displayList.length, list.length]);

  const isAdmin = cloud.isMarketAdmin(social.me);

  const share = useCallback(
    async (v: FeedPost) => {
      const msg = `${v.caption ? v.caption + ' ' : ''}(${v.creator}) - VidVibe`;
      try {
        if (navigator.share) await navigator.share({ title: 'VidVibe', text: msg });
        else {
          await navigator.clipboard.writeText(msg);
          toast('Copied');
        }
      } catch (e) {
        if ((e as { name?: string })?.name !== 'AbortError') toast('Couldn’t share');
      }
    },
    [toast]
  );

  const handleSave = useCallback((id: string) => toggle('saved', id), [toggle]);

  const handleFollow = useCallback(
    (uid: string, alreadyFollowing: boolean) => {
      if (social.me) cloud.setFollow(uid, !alreadyFollowing);
      else cloud.login();
    },
    [social.me]
  );

  const handleLike = useCallback(
    (id: string) =>
      update(id, (x) => ({
        ...x,
        liked: !x.liked,
        likes: x.likes + (x.liked ? -1 : 1),
      })),
    [update]
  );

  const handleComments = useCallback((id: string) => {
    setOpenId(id);
    setText('');
  }, []);

  const postComment = () => {
    if (!openId || !text.trim()) return;
    update(openId, (v) => ({ ...v, comments: [...v.comments, ['You', text.trim()]] }));
    setText('');
  };

  return (
    <div className="relative h-full">
      <div
        ref={box}
        className={`relative z-0 h-full overflow-y-scroll overscroll-y-contain snap-y snap-mandatory no-scrollbar ${
          mode === 'shop' ? 'invisible pointer-events-none' : ''
        }`}
      >
        {mode !== 'shop' &&
          displayList.map(({ v, slotKey }, idx) => (
          <Slide
            key={slotKey}
            slotKey={slotKey}
            v={v}
            saved={social.saved.includes(v.id)}
            onSave={handleSave}
            following={!!v.uid && social.follows.includes(v.uid)}
            onFollow={handleFollow}
            isCurrent={slotKey === effectiveActiveSlot}
            isNext={idx === activeSlotIdx + 1}
            active={!introActive && slotKey === effectiveActiveSlot}
            onTag={setQuery}
            onProfile={onProfile}
            near={Math.abs(idx - activeSlotIdx) <= 1}
            onLike={handleLike}
            onComments={handleComments}
            onShare={share}
            isAdmin={isAdmin}
          />
        ))}
        {mode !== 'shop' && !list.length && (
          <div className="pt-36 px-6 flex flex-col items-center gap-3 text-center text-slate-300">
            {loading ? (
              <>
                <Loader2 size={28} className="animate-spin text-amber-400" />
                <p className="text-sm">ቪዲዮዎች በመጫን ላይ...</p>
              </>
            ) : (
              <p className="text-sm text-slate-400">
                {mode === 'following'
                  ? 'Follow people to see their posts here.'
                  : 'No videos here yet. Upload the first one!'}
              </p>
            )}
          </div>
        )}
      </div>

      {mode === 'shop' && (
        <div className="absolute inset-0 z-10 overflow-hidden bg-[#dbece4] text-[#102a22]">
          <Market
            me={social.me}
            onChat={onChat}
            onBack={() => setMode('foryou')}
            videos={videos.filter((v) => v.cat === 'Market')}
            adminOpenSignal={adminOpenSignal}
          />
        </div>
      )}

      {query !== null && (
        <div className="absolute inset-0 z-30 flex flex-col bg-slate-900 p-4 text-[#1d1b22]">
          <div className="flex gap-2 items-center">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search creators or captions"
              className="flex-1 min-w-0 rounded-full px-4 py-2 text-base"
            />
            <button aria-label="Close search" onClick={() => setQuery(null)} className="p-2">
              <X />
            </button>
          </div>
          <ul className="flex-1 overflow-y-auto mt-3">
            {videos
              .filter((v) =>
                (v.creator + ' ' + (v.username || '') + ' ' + v.caption)
                  .toLowerCase()
                  .includes(q)
              )
              .map((v) => (
                <li key={v.id}>
                  <button
                    className="w-full text-left py-3 border-b border-slate-700"
                    onClick={() => {
                      setQuery(null);
                      setMode('foryou');
                      window.requestAnimationFrame(() => {
                        box.current
                          ?.querySelector(`[data-id="${v.id}"]`)
                          ?.scrollIntoView();
                      });
                    }}
                  >
                    <span className="block font-bold text-amber-400">{v.creator}</span>
                    <span className="text-sm">
                      {v.cat === 'Market' && !cloud.isMarketAdmin(social.me)
                        ? maskContactText(v.caption) || 'No caption'
                        : v.caption || 'No caption'}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}

      {open && (
        <div
          className="absolute inset-0 z-20 flex flex-col justify-end bg-black/50"
          onClick={() => setOpenId(null)}
        >
          <div
            className="h-2/3 flex flex-col rounded-t-3xl bg-slate-900 text-[#1d1b22]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center p-4 border-b border-slate-700">
              <h2 className="font-bold">Comments ({open.comments.length})</h2>
              <button aria-label="Close" onClick={() => setOpenId(null)}>
                <X />
              </button>
            </div>
            <ul className="flex-1 overflow-y-auto p-4 space-y-3">
              {open.comments.map(([who, what], i) => (
                <li key={i}>
                  <p className="text-xs font-bold text-amber-500">{who}</p>
                  <p className="text-sm break-words">{what}</p>
                </li>
              ))}
              {!open.comments.length && (
                <li className="text-slate-400 text-sm">Be the first to comment.</li>
              )}
            </ul>
            <div className="flex gap-2 p-3">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) postComment();
                }}
                placeholder="Add a comment..."
                className="flex-1 min-w-0 rounded-full px-4 py-2 text-base"
              />
              <button
                aria-label="Send"
                onClick={postComment}
                className="p-3 rounded-full bg-emerald-800 text-white"
              >
                <Send size={18} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
