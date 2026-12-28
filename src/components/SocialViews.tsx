import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Pencil, Send } from 'lucide-react';
import * as cloud from '../cloud';
import type { FeedPost, LiveRoomDoc, MessageDoc, PersonProfile, PostDoc } from '../types';

const FIELD =
  'w-full mt-2 rounded-2xl p-3 text-base focus:outline-none';

interface EditProfileProps {
  profile: Partial<PersonProfile>;
  people: PersonProfile[];
  me: cloud.User;
  onClose: () => void;
  toast: (msg: string) => void;
}

export function EditProfile({ profile, people, me, onClose, toast }: EditProfileProps) {
  const [d, setD] = useState({
    name: profile.name || '',
    username: profile.username || '',
    bio: profile.bio || '',
    link: profile.link || '',
    photo: profile.photo || '',
    background: profile.background || '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const url = `${location.origin}/?u=${d.username}`;

  const setField =
    (k: keyof typeof d) => (e: ChangeEvent<HTMLInputElement>) =>
      setD({
        ...d,
        [k]:
          k === 'username'
            ? e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, '')
            : e.target.value,
      });

  const pickImage = (k: 'photo' | 'background') => async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const src = await cloud.uploadImage(file);
      setD((o) => ({ ...o, [k]: src }));
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };

  const save = async () => {
    if (!d.name.trim()) {
      setError('Enter your name.');
      return;
    }
    if (d.username && people.some((p) => p.uid !== me.uid && p.username === d.username)) {
      setError('That username is taken.');
      return;
    }
    const link = d.link.trim();
    setBusy(true);
    try {
      await cloud.saveProfile({
        ...d,
        name: d.name.trim(),
        link: link && !/^https?:\/\//i.test(link) ? 'https://' + link : link,
      });
      toast('Profile saved');
      onClose();
    } catch (err) {
      const e = err as { code?: string; message?: string };
      setError(e.code || e.message || 'Could not save profile');
      setBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 space-y-3">
      <div className="flex justify-between items-center">
        <button aria-label="Back" onClick={onClose} className="text-3xl leading-none">
          ‹
        </button>
        <label className="cursor-pointer px-4 py-2 rounded-full bg-slate-800 text-sm font-bold">
          {d.background ? 'Change background' : 'Add background'}
          <input type="file" accept="image/*" onChange={pickImage('background')} className="sr-only" />
        </label>
      </div>
      {d.background && (
        <img src={d.background} alt="" className="w-full h-24 object-cover rounded-2xl" />
      )}
      <label className="block cursor-pointer text-center font-bold">
        {d.photo ? (
          <img
            src={d.photo}
            alt=""
            referrerPolicy="no-referrer"
            className="w-28 h-28 mx-auto rounded-full object-cover"
          />
        ) : (
          <span className="block w-28 h-28 mx-auto rounded-full bg-slate-800" />
        )}
        Change photo
        <input type="file" accept="image/*" onChange={pickImage('photo')} className="sr-only" />
      </label>
      {(
        [
          ['name', 'Name', 40],
          ['username', 'Username', 24],
          ['bio', 'Bio', 150],
          ['link', 'Links', 200],
        ] as const
      ).map(([k, label, max]) => (
        <label key={k} className="block text-sm font-semibold">
          {label}
          <input
            aria-label={label}
            maxLength={max}
            value={d[k]}
            onChange={setField(k)}
            placeholder={
              k === 'bio'
                ? 'Who you are or what your account is about'
                : k === 'link'
                ? 'Add link'
                : ''
            }
            className={FIELD}
          />
        </label>
      ))}
      {d.username && (
        <button
          onClick={() => {
            navigator.clipboard?.writeText(url);
            toast('Profile link copied');
          }}
          className="text-sm break-all text-amber-400"
        >
          {url} ⧉
        </button>
      )}
      {error && (
        <p role="alert" className="text-amber-400 text-sm font-semibold">
          {error}
        </p>
      )}
      <button
        onClick={save}
        disabled={busy}
        className="w-full py-3 rounded-2xl bg-amber-500 text-slate-900 font-extrabold disabled:opacity-60"
      >
        {busy ? 'Please wait...' : 'Save'}
      </button>
    </div>
  );
}

interface UserPageProps {
  uid: string;
  me: cloud.User;
  people: PersonProfile[];
  posts: PostDoc[];
  onChat: () => void;
  onBack: () => void;
}

export function UserPage({ uid, me, people, posts, onChat, onBack }: UserPageProps) {
  const p = people.find((x) => x.uid === uid) || { uid };
  const theirs = posts.filter((v) => v.uid === uid);
  const name = p.name || theirs[0]?.creator || 'User';
  const follows = (people.find((x) => x.uid === me.uid)?.following || []).includes(uid);
  const stats: [string, number][] = [
    ['Followers', people.filter((x) => (x.following || []).includes(uid)).length],
    ['Following', (p.following || []).length],
    ['Likes', theirs.reduce((n, v) => n + (v.likedBy?.length || 0), 0)],
  ];

  return (
    <div className="h-full overflow-y-auto p-5 text-center">
      <button aria-label="Back" onClick={onBack} className="block text-3xl leading-none">
        ‹
      </button>
      {p.photo ? (
        <img
          src={p.photo}
          alt=""
          referrerPolicy="no-referrer"
          className="w-24 h-24 mx-auto rounded-full object-cover"
        />
      ) : (
        <div className="w-24 h-24 mx-auto rounded-full bg-emerald-800 text-white flex items-center justify-center text-3xl font-bold">
          {name.charAt(0)}
        </div>
      )}
      <h2 className="text-xl font-extrabold mt-2">{name}</h2>
      {p.username && <p className="text-sm text-slate-400">@{p.username}</p>}
      <div className="grid grid-cols-3 my-3">
        {stats.map(([label, n]) => (
          <div key={label}>
            <p className="text-xl font-bold">{n}</p>
            <p className="text-xs text-slate-400">{label}</p>
          </div>
        ))}
      </div>
      {uid !== me.uid && (
        <div className="flex gap-2 justify-center">
          <button
            onClick={() => cloud.setFollow(uid, !follows)}
            className={`px-6 py-2 rounded-full font-bold ${
              follows ? 'bg-slate-800' : 'bg-amber-500 text-slate-900'
            }`}
          >
            {follows ? 'Following' : 'Follow'}
          </button>
          <button onClick={onChat} className="px-6 py-2 rounded-full font-bold bg-slate-800">
            Message
          </button>
        </div>
      )}
      {p.bio && <p className="mt-3 text-sm break-words">{p.bio}</p>}
      <div className="grid grid-cols-3 gap-1 mt-4">
        {theirs.map((v) =>
          v.kind === 'image' ? (
            <img
              key={v.id}
              src={v.src}
              alt={v.caption}
              className="w-full h-40 object-cover rounded"
              style={{ filter: v.filter || 'none' }}
            />
          ) : (
            <video
              key={v.id}
              src={`${v.src}#t=${v.start || 0.1}`}
              controls
              playsInline
              preload="metadata"
              className="w-full h-40 object-cover rounded bg-black"
              style={{ filter: v.filter || 'none' }}
            />
          )
        )}
      </div>
      {!theirs.length && <p className="text-slate-400 mt-4">No posts yet.</p>}
    </div>
  );
}

interface ChatProps {
  uid: string;
  me: cloud.User;
  people: PersonProfile[];
  messages: MessageDoc[];
  onBack: () => void;
  onJoinLive?: (roomId: string) => void;
}

const extractLiveRoomId = (text: string): string | null => {
  const m = text.match(/[?&]live=([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
};

export function Chat({ uid, me, people, messages, onBack, onJoinLive }: ChatProps) {
  const [text, setText] = useState('');
  const list = messages.filter((m) => m.members.includes(uid));
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView();
  }, [list.length]);

  const send = () => {
    if (!text.trim()) return;
    cloud.sendMessage(uid, text.trim());
    setText('');
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-3 p-3 border-b border-slate-700">
        <button aria-label="Back" onClick={onBack} className="text-3xl leading-none">
          ‹
        </button>
        <b>{people.find((p) => p.uid === uid)?.name || 'User'}</b>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {list.map((m) => {
          const liveId = extractLiveRoomId(m.text);
          return (
            <div key={m.id} className={`flex ${m.from === me.uid ? 'justify-end' : ''}`}>
              <div
                className={`px-3 py-2 rounded-2xl text-sm break-words max-w-xs space-y-2 ${
                  m.from === me.uid ? 'bg-amber-500 text-slate-900' : 'bg-slate-800'
                }`}
              >
                <p>{liveId ? m.text.replace(/https?:\/\/\S+/, '').trim() : m.text}</p>
                {liveId && onJoinLive && (
                  <button
                    type="button"
                    onClick={() => onJoinLive(liveId)}
                    className="w-full py-1.5 px-3 rounded-full bg-red-600 text-white text-xs font-extrabold"
                  >
                    ● Join Live Guest Room
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <div className="flex gap-2 p-3">
        <input
          value={text}
          maxLength={500}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) send();
          }}
          placeholder="Message..."
          className="flex-1 min-w-0 rounded-full px-4 py-2 text-base"
        />
        <button
          aria-label="Send message"
          onClick={send}
          className="p-3 rounded-full bg-emerald-800 text-white"
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}

interface ProfileProps {
  social: {
    saved: string[];
    follows: string[];
    me: cloud.User | null;
    profile: Partial<PersonProfile>;
    people: PersonProfile[];
  };
  videos: FeedPost[];
  name: string;
  toast: (msg: string) => void;
}

export function Profile({ social, videos, name, toast }: ProfileProps) {
  const mine = videos.filter((v) => v.mine);
  const [editing, setEditing] = useState(false);

  if (editing && social.me) {
    return (
      <EditProfile
        profile={social.profile}
        people={social.people}
        me={social.me}
        onClose={() => setEditing(false)}
        toast={toast}
      />
    );
  }

  return (
    <div className="h-full overflow-y-auto p-5">
      {social.profile.background && (
        <img
          src={social.profile.background}
          alt=""
          className="w-full h-28 object-cover rounded-3xl mb-3"
        />
      )}
      <div className="flex items-center gap-4">
        <div className="w-16 h-16 shrink-0 rounded-full overflow-hidden bg-emerald-800 flex items-center justify-center text-2xl font-bold text-white">
          {social.profile.photo ? (
            <img
              src={social.profile.photo}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            name.charAt(0)
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xl font-bold truncate">{social.profile.name || name}</p>
          {social.profile.username && (
            <p className="text-sm text-slate-400">@{social.profile.username}</p>
          )}
          {social.me && (
            <div className="space-y-0.5 mt-0.5">
              <p className="text-xs text-slate-400 truncate">
                {cloud.getUserEmails(social.me).join(', ') || 'No email on account'}
              </p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(social.me!.uid).catch(() => {});
                  toast('UID copied');
                }}
                className="text-[10px] font-mono text-slate-500 hover:text-amber-400 truncate max-w-full block text-left"
              >
                UID: {social.me.uid}
              </button>
            </div>
          )}
        </div>
        {social.me && (
          <button
            aria-label="Edit profile"
            onClick={() => setEditing(true)}
            className="p-3 rounded-full bg-slate-800"
          >
            <Pencil size={20} />
          </button>
        )}
      </div>
      {social.profile.bio && <p className="mt-3 text-sm break-words">{social.profile.bio}</p>}
      {/^https?:\/\//.test(social.profile.link || '') && (
        <a
          href={social.profile.link}
          target="_blank"
          rel="noopener noreferrer"
          className="block text-sm underline break-all"
        >
          {social.profile.link}
        </a>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          onClick={social.me ? cloud.logout : cloud.login}
          className="px-4 py-2 rounded-full border border-amber-500 text-sm font-bold"
        >
          {social.me ? 'Sign out' : 'Sign in with Google'}
        </button>
      </div>
      <div className="grid grid-cols-2 my-5 py-5 rounded-3xl bg-gradient-to-br from-[#3F5BD9] to-[#263EA8] text-white shadow-xl text-center">
        <div>
          <p className="text-2xl font-bold">{mine.length}</p>
          <p className="text-xs opacity-90">Posts</p>
        </div>
        <div>
          <p className="text-2xl font-bold">{mine.reduce((n, v) => n + v.likes, 0)}</p>
          <p className="text-xs opacity-90">Total likes</p>
        </div>
      </div>
      <p className="mb-4 text-sm">
        <b className="text-amber-500">Following {social.follows.length}</b>{' '}
        {social.follows.join(', ')}
      </p>
      <h3 className="font-bold mb-2">Saved</h3>
      <ul className="mb-4 text-sm space-y-1">
        {videos
          .filter((v) => social.saved.includes(v.id))
          .map((v) => (
            <li key={v.id}>
              {v.creator}: {v.caption || 'Untitled post'}
            </li>
          ))}
        {!videos.some((v) => social.saved.includes(v.id)) && (
          <li className="text-slate-400">Tap Save on a post to keep it here.</li>
        )}
      </ul>
      <h3 className="font-bold mb-2">My posts</h3>
      {!mine.length && (
        <p className="text-center text-slate-400">
          No uploads yet. Tap Upload to add your first post.
        </p>
      )}
      <div className="grid grid-cols-3 gap-1">
        {mine.map((v) => (
          <div key={v.id}>
            {v.kind === 'image' ? (
              <img
                src={v.src}
                alt={v.caption}
                className="w-full h-40 object-cover rounded bg-black"
              />
            ) : (
              <video
                src={v.src}
                controls
                playsInline
                preload="metadata"
                className="w-full h-40 object-cover rounded bg-black"
              />
            )}
            <p className="text-xs truncate mt-1">{v.caption}</p>
            <button
              onClick={() => cloud.removePost(v)}
              className="text-xs text-amber-400 font-semibold"
            >
              Delete
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

interface FriendsProps {
  people: PersonProfile[];
  me: cloud.User | null;
  follows: string[];
}

export function Friends({ people, me, follows }: FriendsProps) {
  if (!me) {
    return (
      <div className="h-full p-6 text-center">
        <p className="mb-4">Sign in to find friends.</p>
        <button
          onClick={cloud.login}
          className="px-6 py-3 rounded-full bg-amber-500 text-slate-900 font-bold"
        >
          Sign in with Google
        </button>
      </div>
    );
  }
  return (
    <div className="h-full overflow-y-auto p-5">
      <h2 className="text-2xl font-extrabold mb-3">Friends</h2>
      {people
        .filter((p) => p.uid !== me.uid)
        .map((p) => {
          const on = follows.includes(p.uid);
          const back = (p.following || []).includes(me.uid);
          return (
            <div key={p.uid} className="flex items-center gap-3 py-3 border-b border-slate-700">
              <div className="flex-1 min-w-0">
                <p className="font-bold truncate">{p.name || 'User'}</p>
                {back && <p className="text-xs text-slate-400">Follows you</p>}
              </div>
              <button
                onClick={() => cloud.setFollow(p.uid, !on)}
                className={`px-4 py-2 rounded-full text-sm font-bold ${
                  on ? 'bg-slate-700' : 'bg-amber-500 text-slate-900'
                }`}
              >
                {on ? (back ? 'Friends' : 'Following') : back ? 'Follow back' : 'Follow'}
              </button>
            </div>
          );
        })}
    </div>
  );
}

interface InboxViewProps {
  messages: MessageDoc[];
  onChat: (uid: string) => void;
  me: cloud.User | null;
  posts: PostDoc[];
  people: PersonProfile[];
  liveRooms: LiveRoomDoc[];
  dismissedInviteIds?: string[];
  onJoinLive: (roomId: string) => void;
  onDismissLiveInvite?: (roomId: string) => void;
}

export function InboxView({
  messages,
  onChat,
  me,
  posts,
  people,
  liveRooms,
  dismissedInviteIds = [],
  onJoinLive,
  onDismissLiveInvite,
}: InboxViewProps) {
  if (!me) {
    return (
      <div className="h-full p-6 text-center">
        <button
          onClick={cloud.login}
          className="px-6 py-3 rounded-full bg-amber-500 text-slate-900 font-bold"
        >
          Sign in to see your inbox
        </button>
      </div>
    );
  }
  const nameOf = (id: string) => people.find((p) => p.uid === id)?.name || 'Someone';
  const mine = posts.filter((p) => p.uid === me.uid);
  const invitedRooms = liveRooms.filter(
    (r) => (r.invitedUids || []).includes(me.uid) && !dismissedInviteIds.includes(r.id)
  );
  const items: [string, string, string][] = [
    ...people
      .filter((p) => (p.following || []).includes(me.uid))
      .map((p): [string, string, string] => [
        'f' + p.uid,
        p.name || 'Someone',
        'started following you',
      ]),
    ...mine.flatMap((p) =>
      (p.comments || [])
        .filter((c) => c.who !== me.displayName)
        .map((c, i): [string, string, string] => [
          'c' + p.id + i,
          c.who,
          'commented: ' + c.what,
        ])
    ),
    ...mine.flatMap((p) =>
      (p.likedBy || [])
        .filter((id) => id !== me.uid)
        .map((id): [string, string, string] => [
          'l' + p.id + id,
          nameOf(id),
          'liked your post ' + (p.caption || ''),
        ])
    ),
  ];

  const latestThreads = [
    ...new Map(
      messages.map((m) => [m.members.find((x) => x !== me.uid) || me.uid, m])
    ),
  ].sort((a, b) => b[1].at - a[1].at);

  return (
    <div className="h-full overflow-y-auto p-5">
      <h2 className="text-2xl font-extrabold mb-3">Inbox</h2>
      {invitedRooms.map((r) => (
        <div
          key={'live-' + r.id}
          className="flex items-center gap-3 p-3 mb-2 rounded-2xl bg-slate-800 border border-amber-500/50"
        >
          <div className="flex-1 min-w-0">
            <p className="text-xs font-extrabold text-amber-500">LIVE INVITATION</p>
            <p className="text-sm font-bold truncate">
              {r.hostName}: {r.title}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onJoinLive(r.id)}
            className="px-3.5 py-1.5 rounded-full bg-amber-500 text-slate-900 text-xs font-extrabold shrink-0"
          >
            Join
          </button>
          {onDismissLiveInvite && (
            <button
              type="button"
              aria-label="Dismiss invitation"
              onClick={() => onDismissLiveInvite(r.id)}
              className="text-slate-400 hover:text-white text-xs px-1 shrink-0"
            >
              ✕
            </button>
          )}
        </div>
      ))}
      {latestThreads.map(([id, m]) => (
        <button
          key={id}
          onClick={() => onChat(id)}
          className="block w-full text-left py-3 border-b border-slate-700"
        >
          <b className="block">{nameOf(id)}</b>
          <span className="block text-sm text-slate-400 truncate">{m.text}</span>
        </button>
      ))}
      {items.map(([key, who, what]) => (
        <p key={key} className="py-3 border-b border-slate-700 text-sm break-words">
          <b className="text-amber-400">{who}</b> {what}
        </p>
      ))}
      {!items.length && !messages.length && !invitedRooms.length && (
        <p className="text-slate-400">
          Live invites, new followers, likes and comments will appear here.
        </p>
      )}
    </div>
  );
}
