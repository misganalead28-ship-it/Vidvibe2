import { useCallback, useEffect, useState } from 'react';
import { Home, Inbox, PlusSquare, Search, ShieldCheck, User, Users } from 'lucide-react';
import * as cloud from './cloud';
import { FeedView } from './components/FeedView';
import { Chat, Friends, InboxView, Profile, UserPage } from './components/SocialViews';
import { CreatorStudio } from './components/CreatorStudio';
import { LiveRoom } from './components/LiveRoom';
import { SplashScreen } from './components/SplashScreen';
import type {
  FeedPost,
  LiveRoomDoc,
  MessageDoc,
  PersonProfile,
  PostDoc,
  PublishPayload,
  SocialState,
} from './types';

type TabKey = 'home' | 'friends' | 'upload' | 'inbox' | 'profile' | 'live';

const Logo = () => (
  <img
    src="/assets/aistudio/Gemini_Generated_Image_1a2424d9204cf090_b3e23ea9.png"
    alt="VidVibe logo"
    width={34}
    height={34}
    className="w-8 h-8 object-contain shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]"
  />
);

export default function App() {
  const [tab, setTab] = useState<TabKey>('home');
  const [feedMode, setFeedMode] = useState<'following' | 'foryou' | 'shop'>('foryou');
  const [name, setName] = useState('Guest creator');
  const [note, setNote] = useState('');
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const toast = useCallback((m: string) => {
    setNote(m);
    const delay = m.length > 50 ? 6000 : 2800;
    window.setTimeout(() => setNote((prev) => (prev === m ? '' : prev)), delay);
  }, []);

  useEffect(() => {
    cloud.setErrorListener((msg, code) => {
      if (code === 'auth/unauthorized-domain') {
        setUnauthorizedHost(window.location.hostname);
      } else {
        toast(msg);
      }
    });
    return () => cloud.setErrorListener(null);
  }, [toast]);

  const [social, setSocial] = useState<SocialState>(() => {
    try {
      return JSON.parse(localStorage.getItem('vidvibe-social') || '') || { saved: [], follows: [] };
    } catch {
      return { saved: [], follows: [] };
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('vidvibe-social', JSON.stringify(social));
    } catch {
      // ignore storage errors
    }
  }, [social]);

  const toggle = (key: 'saved' | 'follows', x: string) =>
    setSocial((o) => ({
      ...o,
      [key]: o[key].includes(x) ? o[key].filter((y) => y !== x) : [...o[key], x],
    }));

  const [sending, setSending] = useState<number | null>(null);
  useEffect(() => {
    if (sending === null) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [sending !== null]);

  const [query, setQuery] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get('u')
  );
  const [joinLiveId, setJoinLiveId] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get('live')
  );
  const [isLive, setIsLive] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const [chat, setChat] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageDoc[]>([]);
  const [liveRooms, setLiveRooms] = useState<LiveRoomDoc[]>([]);
  const [liveDenied, setLiveDenied] = useState(false);
  const [dismissedInviteIds, setDismissedInviteIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('vidvibe-dismissed-invites') || '[]');
    } catch {
      return [];
    }
  });
  const dismissInvite = (roomId: string) => {
    setDismissedInviteIds((prev) => {
      if (prev.includes(roomId)) return prev;
      const next = [...prev, roomId].slice(-50);
      try {
        localStorage.setItem('vidvibe-dismissed-invites', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    cloud.dismissLiveInvite(roomId);
  };
  const [me, setMe] = useState<cloud.User | null>(null);
  const [isDbAdmin, setIsDbAdmin] = useState(false);
  const [adminOpenSignal, setAdminOpenSignal] = useState(0);
  const [posts, setPosts] = useState<PostDoc[]>(() => cloud.loadCachedPosts());
  const [postsReady, setPostsReady] = useState<boolean>(() => cloud.loadCachedPosts().length > 0);
  const [people, setPeople] = useState<PersonProfile[]>([]);

  useEffect(() => {
    if (joinLiveId) setTab('live');
  }, [joinLiveId]);

  useEffect(
    () =>
      cloud.watchUser((u) => {
        setMe(u);
        if (u) setName(u.displayName || 'User');
      }),
    []
  );
  useEffect(() => {
    if (!me) {
      setIsDbAdmin(false);
      return;
    }
    let active = true;
    cloud.isAdmin(me.uid).then(
      (ok) => {
        if (active) setIsDbAdmin(ok);
      },
      () => {
        if (active) setIsDbAdmin(false);
      }
    );
    return () => {
      active = false;
    };
  }, [me]);
  useEffect(
    () =>
      cloud.watchPosts((next) => {
        setPosts(next);
        setPostsReady(true);
      }),
    []
  );
  useEffect(() => {
    if (!me) {
      setLiveRooms([]);
      setLiveDenied(false);
      return;
    }
    return cloud.watchLiveRooms(setLiveRooms, setLiveDenied);
  }, [me]);
  useEffect(() => {
    if (!me) {
      setPeople([]);
      return;
    }
    return cloud.watchPeople(setPeople);
  }, [me]);
  useEffect(() => {
    setMessages([]);
    if (!me) return;
    return cloud.watchMessages(me.uid, setMessages);
  }, [me]);
  useEffect(() => {
    setView(null);
    setChat(null);
  }, [tab, query, me]);

  const profile: Partial<PersonProfile> = people.find((p) => p.uid === me?.uid) || {};
  const feed: FeedPost[] = posts.map((p) => {
    const who: Partial<PersonProfile> = people.find((x) => x.uid === p.uid) || {};
    const likedBy = p.likedBy || [];
    const comments = (p.comments || []).map((c): [string, string] => [c.who, c.what]);
    return {
      ...p,
      creator: who.name || p.creator || 'User',
      photo: who.photo || p.photo,
      username: who.username || p.username,
      mine: !!me && p.uid === me.uid,
      likedBy,
      liked: !!me && likedBy.includes(me.uid),
      likes: likedBy.length,
      comments,
    };
  });

  const follows = people.find((p) => p.uid === me?.uid)?.following || [];

  const update = (id: string, fn: (v: FeedPost) => FeedPost) => {
    const v = feed.find((x) => x.id === id);
    if (!v) return;
    if (!me) {
      cloud.login();
      return;
    }
    const next = fn(v);
    if (next.liked !== v.liked) cloud.setLike(id, next.liked);
    if (next.comments.length > v.comments.length) {
      const latest = next.comments[next.comments.length - 1];
      if (latest) cloud.addComment(id, latest[1]);
    }
  };

  const add = (payload: PublishPayload) => {
    setSending(0);
    setTab('home');
    cloud
      .publish({ ...payload, profile }, setSending)
      .then(() => toast('Posted!'))
      .catch((e: { code?: string; message?: string }) =>
        toast('Upload failed: ' + (e.code || e.message || 'Unknown error'))
      )
      .finally(() => setSending(null));
  };

  const isAdmin = cloud.isMarketAdmin(me) || isDbAdmin;
  const openAdmin = useCallback(() => {
    setView(null);
    setChat(null);
    setQuery(null);
    setTab('home');
    setFeedMode('shop');
    setAdminOpenSignal((n) => n + 1);
  }, []);

  useEffect(() => {
    if (tab !== 'home' || feedMode !== 'shop') {
      setAdminOpenSignal(0);
    }
  }, [tab, feedMode]);

  const inSubView = Boolean(me && (chat || view));
  const onHomeFeed = tab === 'home' && !inSubView;
  const onLiveStudio = tab === 'live' && !inSubView;
  const isLightHeader = !onHomeFeed || feedMode === 'shop';
  const invitedRooms = me
    ? liveRooms.filter(
        (r) =>
          (r.invitedUids || []).includes(me.uid) &&
          !dismissedInviteIds.includes(r.id) &&
          !(r.guests || []).some((g) => g.uid === me.uid)
      )
    : [];
  const liveInviteCount = invitedRooms.length;
  const pendingInviteBanner =
    !isLive && !onLiveStudio ? invitedRooms[0] || null : null;

  return (
    <div id="r" lang="en" className="flex justify-center bg-black" style={{ height: '100dvh', minHeight: 560 }}>
      <SplashScreen onDone={() => setSplashDone(true)} />
      <div className="relative flex flex-col w-full max-w-md h-full bg-slate-900 text-white overflow-hidden">
        {!onLiveStudio && (
        <header
          className={`flex flex-col z-30 ${
            onHomeFeed
              ? `absolute top-0 inset-x-0 pointer-events-none ${
                  feedMode === 'shop'
                    ? 'header-light bg-transparent'
                    : 'bg-gradient-to-b from-black/55 via-black/20 to-transparent'
                }`
              : 'header-light relative'
          }`}
        >
          <div className="flex items-center flex-nowrap gap-1.5 px-2.5 py-2.5 pointer-events-auto">
            <button
              type="button"
              aria-label="VidVibe Home"
              onClick={() => {
                setTab('home');
                setFeedMode('foryou');
                setQuery(null);
                setView(null);
                setChat(null);
              }}
              className="shrink-0 flex items-center"
            >
              <Logo />
            </button>

            {onHomeFeed ? (
              <div className="flex items-center justify-center gap-1 flex-1 min-w-0 flex-nowrap">
                {(
                  [
                    ['following', 'Following'],
                    ['foryou', 'For You'],
                    ['shop', 'Shop'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFeedMode(k)}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition ${
                      feedMode === k
                        ? 'bg-amber-500 text-slate-900 shadow-md'
                        : feedMode === 'shop'
                        ? 'bg-white/75 border border-[#d9d3c7]/80 text-[#1d1b22]'
                        : 'text-white/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] hover:bg-white/15'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <h1 className="text-lg font-extrabold tracking-tight whitespace-nowrap truncate">
                VidVibe
              </h1>
            )}

            <div className={`flex items-center gap-1.5 shrink-0 ${onHomeFeed ? '' : 'ml-auto'}`}>
              {!onHomeFeed && isAdmin && (
                <button
                  type="button"
                  onClick={openAdmin}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#d4af67] text-[#0e261f] text-[11px] font-extrabold shadow-sm whitespace-nowrap shrink-0 hover:bg-[#e0be78] transition"
                >
                  <ShieldCheck size={13} />
                  <span>አስተዳደር</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Search"
                onClick={() => {
                  setTab('home');
                  setQuery('');
                }}
                className="w-8 h-8 rounded-full glass flex items-center justify-center shrink-0"
              >
                <Search size={16} />
              </button>
              <button
                type="button"
                onClick={() => setTab('live')}
                className={`relative px-2.5 py-1 rounded-full text-[11px] font-extrabold border whitespace-nowrap shrink-0 ${
                  isLive
                    ? 'bg-red-600 border-red-600 text-white'
                    : isLightHeader
                    ? 'bg-white/80 border-[#d9d3c7] text-[#1d1b22]'
                    : 'bg-black/25 border-white/30 text-white backdrop-blur-sm'
                }`}
              >
                ● LIVE
                {liveInviteCount > 0 && !isLive && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] font-extrabold flex items-center justify-center">
                    {liveInviteCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {onHomeFeed && feedMode !== 'shop' && isAdmin && (
            <div className="flex justify-end px-2.5 pb-1.5 pointer-events-none">
              <button
                type="button"
                onClick={openAdmin}
                className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#d4af67] text-[#0e261f] text-[11px] font-extrabold shadow-lg border border-[#f5e5b6]/70 hover:bg-[#e0be78] transition"
              >
                <ShieldCheck size={13} />
                <span>አስተዳደር</span>
              </button>
            </div>
          )}
        </header>
        )}

        {sending !== null && (
          <div
            role="status"
            className={`bg-emerald-800 text-white text-center text-xs font-bold py-1 overflow-hidden ${
              onHomeFeed ? 'absolute top-14 inset-x-3 z-20 rounded-full shadow-lg' : 'relative'
            }`}
          >
            <div
              className="absolute inset-y-0 left-0 bg-emerald-600 transition-all"
              style={{ width: sending + '%' }}
            />
            <span className="relative">
              {sending < 100 ? `Uploading ${sending}%. Keep the app open.` : 'Finishing...'}
            </span>
          </div>
        )}

        {pendingInviteBanner && (
          <div className="absolute top-14 inset-x-3 z-40 flex items-center gap-2.5 p-2.5 rounded-2xl bg-[#1d1b22]/90 backdrop-blur-md border border-amber-400/70 text-white shadow-2xl">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ff2d55] animate-pulse shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-extrabold text-amber-400 uppercase">
                Live Invitation
              </p>
              <p className="text-xs font-bold truncate">
                {pendingInviteBanner.hostName} invited you to Guest Room
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                dismissInvite(pendingInviteBanner.id);
                setJoinLiveId(pendingInviteBanner.id);
                setTab('live');
                setChat(null);
                setView(null);
              }}
              className="px-3 py-1 rounded-full bg-amber-500 text-slate-900 text-xs font-extrabold shrink-0"
            >
              Join
            </button>
            <button
              type="button"
              aria-label="Dismiss invitation"
              onClick={() => dismissInvite(pendingInviteBanner.id)}
              className="text-white/70 hover:text-white text-sm px-1 shrink-0"
            >
              ✕
            </button>
          </div>
        )}

        <main className="flex-1 min-h-0">
          {me && chat ? (
            <Chat
              uid={chat}
              me={me}
              people={people}
              messages={messages}
              onBack={() => setChat(null)}
              onJoinLive={(roomId) => {
                setJoinLiveId(roomId);
                setChat(null);
                setTab('live');
              }}
            />
          ) : me && view ? (
            <UserPage
              uid={view}
              me={me}
              people={people}
              posts={posts}
              onChat={() => setChat(view)}
              onBack={() => setView(null)}
            />
          ) : (
            <>
              {tab === 'home' && (
                <FeedView
                  onProfile={(id) => (me ? setView(id) : cloud.login())}
                  onChat={(id) => (me ? setChat(id) : cloud.login())}
                  query={query}
                  setQuery={setQuery}
                  social={{ ...social, follows, me }}
                  toggle={toggle}
                  videos={feed}
                  update={update}
                  toast={toast}
                  mode={feedMode}
                  setMode={setFeedMode}
                  introActive={!splashDone}
                  loading={!postsReady}
                  adminOpenSignal={adminOpenSignal}
                />
              )}
              {tab === 'inbox' && (
                <InboxView
                  messages={messages}
                  onChat={setChat}
                  me={me}
                  posts={posts}
                  people={people}
                  liveRooms={liveRooms}
                  dismissedInviteIds={dismissedInviteIds}
                  onDismissLiveInvite={dismissInvite}
                  onJoinLive={(roomId) => {
                    dismissInvite(roomId);
                    setJoinLiveId(roomId);
                    setTab('live');
                  }}
                />
              )}
              {tab === 'friends' && (
                <Friends people={people} me={me} follows={follows} />
              )}
              {tab === 'live' && (
                <LiveRoom
                  me={me}
                  profile={profile}
                  people={people}
                  follows={follows}
                  rooms={liveRooms}
                  rulesBlocked={liveDenied}
                  dismissedInviteIds={dismissedInviteIds}
                  onDismissInvite={dismissInvite}
                  initialRoomId={joinLiveId}
                  onClearInitialRoom={() => setJoinLiveId(null)}
                  onClose={() => setTab('home')}
                  onState={setIsLive}
                  toast={toast}
                />
              )}
              {tab === 'upload' && (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm text-slate-400">
                    Open the studio to record with filters or pick a video.
                  </p>
                  <button
                    onClick={() => setStudioOpen(true)}
                    className="px-6 py-3 rounded-full bg-amber-500 text-slate-900 font-bold"
                  >
                    Open Camera & Create
                  </button>
                </div>
              )}
              {tab === 'profile' && (
                <Profile
                  social={{
                    ...social,
                    follows: people
                      .filter((p) => follows.includes(p.uid))
                      .map((p) => p.name || 'User'),
                    me,
                    profile,
                    people,
                  }}
                  videos={feed}
                  name={name}
                  toast={toast}
                  onOpenAdmin={isAdmin ? openAdmin : undefined}
                />
              )}
            </>
          )}
        </main>

        {!(onLiveStudio && isLive) && (
        <nav
          className={`grid grid-cols-5 items-end mx-3 mb-2 rounded-3xl shadow-2xl ${
            onLiveStudio ? 'nav-glass absolute bottom-0 inset-x-0 z-30' : 'relative z-30'
          }`}
        >
          {(
            [
              ['home', 'Home', Home],
              ['friends', 'Friends', Users],
              ['upload', 'Upload', PlusSquare],
              ['inbox', 'Inbox', Inbox],
              ['profile', 'Profile', User],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              aria-label={label}
              onClick={() => {
                if (key === 'upload') {
                  if (sending !== null) {
                    toast('Your post is still uploading.');
                    return;
                  }
                  setStudioOpen(true);
                  return;
                }
                if (key === 'home' && tab === 'home' && feedMode === 'shop') {
                  setFeedMode('foryou');
                }
                setTab(key);
                setView(null);
                setChat(null);
              }}
              aria-current={tab === key ? 'page' : undefined}
              className={`flex flex-col items-center py-2 text-xs font-bold ${
                tab === key
                  ? onLiveStudio
                    ? 'text-white'
                    : 'text-amber-500'
                  : onLiveStudio
                  ? 'text-white/75'
                  : 'text-slate-400'
              }`}
            >
              {key === 'upload' ? (
                <span className="upload-btn">
                  <Icon size={22} color="#fff" />
                </span>
              ) : (
                <span
                  className={`relative px-3 py-1 rounded-full ${
                    tab === key ? 'bg-emerald-800 text-white' : ''
                  }`}
                >
                  <Icon size={22} />
                  {key === 'inbox' && liveInviteCount > 0 && (
                    <span className="absolute -top-1 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold flex items-center justify-center">
                      {liveInviteCount}
                    </span>
                  )}
                </span>
              )}
              {key !== 'upload' && label}
            </button>
          ))}
        </nav>
        )}

        {studioOpen && (
          <CreatorStudio
            onClose={() => setStudioOpen(false)}
            onAdd={add}
            onOpenLive={() => {
              setStudioOpen(false);
              setTab('live');
            }}
            creator={name.trim() || 'Guest'}
            signedIn={!!me}
            onSignIn={cloud.login}
            toast={toast}
          />
        )}

        {note && (
          <div
            role="status"
            className="absolute bottom-20 left-1/2 -translate-x-1/2 z-40 max-w-[92%] text-center rounded-2xl bg-emerald-800 text-white px-4 py-2 text-sm shadow-lg"
          >
            {note}
          </div>
        )}

        {unauthorizedHost && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Authorize domain for Google Sign-In"
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-5"
            onClick={() => setUnauthorizedHost(null)}
          >
            <div
              className="w-full max-w-sm rounded-3xl bg-white text-[#1d1b22] p-5 shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-lg font-extrabold">Authorize this domain</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Google Sign-In is blocked because this domain is not listed under{' '}
                <b>Authorized domains</b> in your Firebase project (
                <b>Authentication → Settings → Authorized domains</b>).
              </p>
              <div className="rounded-xl bg-[#efebe4] px-3 py-2 text-xs font-mono break-all select-all">
                {unauthorizedHost}
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(unauthorizedHost);
                    toast('Domain copied');
                  }}
                  className="flex-1 py-2.5 rounded-2xl bg-amber-500 text-slate-900 font-bold text-sm"
                >
                  Copy domain
                </button>
                <button
                  type="button"
                  onClick={() => setUnauthorizedHost(null)}
                  className="px-4 py-2.5 rounded-2xl bg-[#efebe4] text-[#1d1b22] font-bold text-sm"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
