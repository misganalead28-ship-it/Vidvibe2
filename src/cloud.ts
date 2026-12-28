import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  HypermarketCategory,
  HypermarketItem,
  HypermarketOrder,
  HypermarketOrderItem,
  HypermarketPaymentMethod,
  LiveGuest,
  LiveMessageDoc,
  LiveRoomDoc,
  LiveSignalDoc,
  ListingDoc,
  MessageDoc,
  NewListingInput,
  OrderDoc,
  PersonProfile,
  PostDoc,
  PublishPayload,
} from './types';
import { isImageKitEnabled, uploadMediaToImageKit } from './imagekit';
import { isSupabaseMediaEnabled, uploadMediaToSupabase } from './supabase';
import { makeDealCode, maskContactText } from './contactMask';

const firebaseConfig = {
  apiKey: 'AIzaSyAvoofHzzLMGjBbuHEG3HW5MLBXumJXzgk',
  authDomain: 'edir-payment-system.firebaseapp.com',
  projectId: 'edir-payment-system',
  storageBucket: 'edir-payment-system.firebasestorage.app',
  messagingSenderId: '820155991547',
  appId: '1:820155991547:web:a67dba45c6134c975e775e',
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, {
  experimentalAutoDetectLongPolling: true,
});

const CLOUDINARY_BASE = 'https://api.cloudinary.com/v1_1/f6lrerbz';
const CLOUDINARY_PRESET = 'Vidvibe';

type ErrorListener = (message: string, code?: string) => void;
let errorListener: ErrorListener | null = null;

export function setErrorListener(fn: ErrorListener | null) {
  errorListener = fn;
}

const reportError = (err: unknown) => {
  const e = err as { code?: string; message?: string };
  const code = e?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return;
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    errorListener?.(
      `Add "${host}" to Authorized domains in Firebase Console (Authentication → Settings).`,
      code
    );
    return;
  }
  if (code === 'auth/popup-blocked') {
    errorListener?.('Sign-in popup was blocked by your browser. Allow popups and try again.', code);
    return;
  }
  if (
    code === 'auth/web-storage-unsupported' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    errorListener?.(
      'Browser blocked sign-in storage inside this preview. Open the app in a full browser tab and sign in.',
      code
    );
    return;
  }
  const msg = code || e?.message || 'Something went wrong';
  console.error('VidVibe:', msg, err);
  errorListener?.(msg, code);
};

export const login = () => {
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');
  provider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, provider).catch(reportError);
};

export const logout = () => signOut(auth).catch(reportError);

export const watchUser = (cb: (user: User | null) => void) =>
  onAuthStateChanged(auth, (user) => {
    if (user) {
      getDoc(doc(db, 'users', user.uid))
        .then((snap) => {
          const data = snap.data() || {};
          return setDoc(
            doc(db, 'users', user.uid),
            {
              name: data.name || user.displayName || 'User',
              photo: data.photo ?? (user.photoURL || ''),
            },
            { merge: true }
          );
        })
        .catch(reportError);
    }
    cb(user);
  });

const POSTS_CACHE_KEY = 'vidvibe-posts-cache-v1';

export function loadCachedPosts(): PostDoc[] {
  try {
    const raw = localStorage.getItem(POSTS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? [...(parsed as PostDoc[])].sort((a, b) => (b.created || 0) - (a.created || 0))
      : [];
  } catch {
    return [];
  }
}

function saveCachedPosts(posts: PostDoc[]) {
  try {
    localStorage.setItem(POSTS_CACHE_KEY, JSON.stringify(posts.slice(0, 60)));
  } catch {
    // ignore quota/private mode errors
  }
}

export const watchPosts = (cb: (posts: PostDoc[]) => void) => {
  let stopped = false;
  let attempt = 0;
  let timer: number | null = null;
  let unsub: (() => void) | null = null;

  const clearTimer = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };

  const subscribe = () => {
    if (stopped) return;
    clearTimer();
    unsub?.();
    unsub = onSnapshot(
      query(collection(db, 'posts'), orderBy('created', 'desc'), limit(200)),
      (snap) => {
        attempt = 0;
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PostDoc, 'id'>),
        }));
        saveCachedPosts(list);
        cb(list);
      },
      (err) => {
        if (stopped) return;
        const code = (err as { code?: string })?.code || '';
        console.warn('VidVibe: watchPosts transient error, retrying…', code || err);
        const delay = Math.min(15000, 2000 * Math.pow(2, attempt++));
        timer = window.setTimeout(subscribe, delay);
      }
    );
  };

  const onOnline = () => {
    attempt = 0;
    subscribe();
  };

  subscribe();
  window.addEventListener('online', onOnline);

  return () => {
    stopped = true;
    clearTimer();
    window.removeEventListener('online', onOnline);
    unsub?.();
  };
};

export const watchPeople = (cb: (people: PersonProfile[]) => void) =>
  onSnapshot(
    collection(db, 'users'),
    (snap) => cb(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<PersonProfile, 'uid'>) }))),
    reportError
  );

async function compressImage(file: File): Promise<Blob | File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1440 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width * scale;
    canvas.height = bmp.height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.82)
    );
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

interface CloudinaryResult {
  secure_url: string;
  public_id?: string;
  existing?: boolean;
  error?: { message?: string };
}

function makeUploadFilename(file: Blob | File, resourceType: 'image' | 'video' | 'auto'): {
  base: string;
  filename: string;
} {
  const uid = auth.currentUser?.uid?.slice(0, 6) || 'u';
  const rand = Math.random().toString(36).slice(2, 9);
  const base = `vv_${uid}_${Date.now()}_${rand}`;
  const origName = file instanceof File ? file.name : '';
  const origExt = origName.includes('.') ? origName.split('.').pop()?.toLowerCase() : '';
  const mime = file.type || '';
  const ext =
    origExt ||
    (mime.includes('png')
      ? 'png'
      : mime.includes('webp')
      ? 'webp'
      : mime.includes('mp4')
      ? 'mp4'
      : mime.includes('webm')
      ? 'webm'
      : mime.includes('quicktime')
      ? 'mov'
      : resourceType === 'video'
      ? 'mp4'
      : resourceType === 'image'
      ? 'jpg'
      : 'bin');
  return { base, filename: `${base}.${ext}` };
}

function sendCloudinaryRequest(
  endpoint: string,
  file: Blob | File,
  filename: string,
  onProgress: (pct: number) => void,
  publicId?: string
): Promise<CloudinaryResult> {
  const form = new FormData();
  form.append('file', file, filename);
  form.append('upload_preset', CLOUDINARY_PRESET);
  if (publicId) form.append('public_id', publicId);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) onProgress(Math.round((ev.loaded / ev.total) * 100));
    };
    xhr.onload = () => {
      let json: Partial<CloudinaryResult> = {};
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        // handled below
      }
      if (json.secure_url) resolve(json as CloudinaryResult);
      else reject(new Error(json.error?.message || 'Cloudinary upload failed'));
    };
    xhr.onerror = () => reject(new Error('Network error'));
    xhr.send(form);
  });
}

async function uploadToCloud(
  file: Blob | File,
  onProgress: (pct: number) => void,
  resourceType: 'image' | 'video' | 'auto' = 'auto'
): Promise<CloudinaryResult> {
  const endpoint = `${CLOUDINARY_BASE}/${resourceType}/upload`;
  const { base, filename } = makeUploadFilename(file, resourceType);
  let res = await sendCloudinaryRequest(endpoint, file, filename, onProgress);

  // If the unsigned preset matched an existing file (e.g. fixed public_id or non-unique filename),
  // retry once with an explicit unique public_id instead of silently returning the wrong image!
  if (res.existing) {
    try {
      res = await sendCloudinaryRequest(endpoint, file, filename, onProgress, base);
    } catch {
      // fall through to clear error message below
    }
    if (res.existing) {
      throw new Error(
        'Cloudinary preset "Vidvibe" is returning an old file. In Cloudinary → Settings → Upload → Upload presets → Vidvibe, clear any fixed Public ID and turn ON "Unique filename".'
      );
    }
  }
  return res;
}

async function uploadMedia(
  file: Blob | File,
  onProgress: (pct: number) => void,
  resourceType: 'image' | 'video' | 'auto' = 'auto',
  folder = 'posts'
): Promise<{ secure_url: string; provider: 'imagekit' | 'supabase' | 'cloudinary' }> {
  const { filename } = makeUploadFilename(file, resourceType);
  const uid = auth.currentUser?.uid || 'anon';

  if (isImageKitEnabled() && auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      const url = await uploadMediaToImageKit(
        file,
        filename,
        `vidvibe/${folder}/${uid}`,
        idToken,
        onProgress
      );
      return { secure_url: url, provider: 'imagekit' };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'ImageKit upload failed';
      console.warn('VidVibe: ImageKit upload failed, falling back.', reason);
      errorListener?.(`ImageKit: ${reason} — falling back to backup storage.`, 'imagekit-fallback');
      onProgress(0);
    }
  }

  if (isSupabaseMediaEnabled()) {
    try {
      const publicUrl = await uploadMediaToSupabase(file, `${folder}/${uid}/${filename}`, onProgress);
      return { secure_url: publicUrl, provider: 'supabase' };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Supabase upload failed';
      console.warn('VidVibe: Supabase Storage upload failed, falling back to Cloudinary.', reason);
      errorListener?.(`Supabase: ${reason} — uploaded via Cloudinary instead.`, 'supabase-fallback');
      onProgress(0);
    }
  }
  const cloudRes = await uploadToCloud(file, onProgress, resourceType);
  return { secure_url: cloudRes.secure_url, provider: 'cloudinary' };
}

export async function publish(
  payload: PublishPayload,
  onProgress: (pct: number) => void
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  const id = String(Date.now());
  const isImage = payload.kind === 'image';
  const mediaFile = isImage ? await compressImage(payload.file) : payload.file;
  const uploaded = await uploadMedia(mediaFile, onProgress, isImage ? 'image' : 'video', 'posts');
  const music = payload.musicFile
    ? (await uploadMedia(payload.musicFile, () => {}, 'auto', 'music')).secure_url
    : payload.music || '';
  const transform = isImage ? 'f_jpg,q_auto' : 'f_mp4,vc_h264,q_auto:eco,w_720,ac_aac';
  const src =
    uploaded.provider === 'cloudinary'
      ? uploaded.secure_url.replace('/upload/', `/upload/${transform}/`)
      : uploaded.secure_url;

  await setDoc(doc(db, 'posts', id), {
    uid: user.uid,
    creator: payload.profile?.name || user.displayName || 'User',
    username: payload.profile?.username || '',
    src,
    kind: payload.kind,
    filter: payload.filter || 'none',
    start: payload.start || 0,
    end: payload.end || 0,
    speed: payload.speed || 1,
    text: payload.text || '',
    textStyle: payload.textStyle || {},
    photo: payload.profile?.photo || user.photoURL || '',
    music,
    mute: !!payload.mute,
    cat: payload.cat,
    caption: payload.caption,
    phone: payload.phone,
    likedBy: [],
    comments: [],
    created: Date.now(),
  });
}

export const setLike = (postId: string, liked: boolean) => {
  const user = auth.currentUser;
  if (!user) return Promise.resolve();
  return updateDoc(doc(db, 'posts', postId), {
    likedBy: liked ? arrayUnion(user.uid) : arrayRemove(user.uid),
  }).catch(reportError);
};

export const addComment = (postId: string, what: string) => {
  const user = auth.currentUser;
  if (!user) return Promise.resolve();
  return updateDoc(doc(db, 'posts', postId), {
    comments: arrayUnion({
      who: user.displayName || 'User',
      what,
      at: Date.now(),
    }),
  }).catch(reportError);
};

export const setFollow = (targetUid: string, follow: boolean) => {
  const user = auth.currentUser;
  if (!user) return Promise.resolve();
  return setDoc(
    doc(db, 'users', user.uid),
    { following: follow ? arrayUnion(targetUid) : arrayRemove(targetUid) },
    { merge: true }
  ).catch(reportError);
};

export const removePost = (post: { id: string }) =>
  deleteDoc(doc(db, 'posts', post.id)).catch(reportError);

export const saveProfile = (data: Partial<PersonProfile>) => {
  const user = auth.currentUser;
  if (!user) return Promise.reject(new Error('Please sign in first.'));
  return setDoc(doc(db, 'users', user.uid), data, { merge: true });
};

export const uploadImage = async (file: File, folder = 'images'): Promise<string> =>
  (await uploadMedia(await compressImage(file), () => {}, 'image', folder)).secure_url;

export const watchMessages = (uid: string, cb: (messages: MessageDoc[]) => void) =>
  onSnapshot(
    query(collection(db, 'messages'), where('members', 'array-contains', uid)),
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MessageDoc, 'id'>) }))
          .sort((a, b) => a.at - b.at)
      ),
    reportError
  );

export const sendMessage = (targetUid: string, text: string) => {
  const user = auth.currentUser;
  if (!user) return Promise.resolve();
  return addDoc(collection(db, 'messages'), {
    members: [user.uid, targetUid],
    from: user.uid,
    text,
    at: Date.now(),
  }).catch(reportError);
};

export const MAX_GUESTS = 3;

export const watchLiveRooms = (
  cb: (rooms: LiveRoomDoc[]) => void,
  onPermissionDenied?: (denied: boolean) => void
) =>
  onSnapshot(
    query(collection(db, 'liveRooms'), where('active', '==', true)),
    (snap) => {
      onPermissionDenied?.(false);
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<LiveRoomDoc, 'id'>) }))
          .sort((a, b) => (b.created || 0) - (a.created || 0))
      );
    },
    (err) => {
      if ((err as { code?: string })?.code === 'permission-denied') {
        onPermissionDenied?.(true);
        cb([]);
        return;
      }
      reportError(err);
    }
  );

export const createLiveRoom = async (
  title: string,
  profile?: Partial<PersonProfile>,
  allowGuestRequests = true
): Promise<string> => {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  const id = `${user.uid}_${Date.now()}`;
  const now = Date.now();
  const hostName = profile?.name || user.displayName || 'Host';
  const hostPhoto = profile?.photo || user.photoURL || '';
  await setDoc(doc(db, 'liveRooms', id), {
    hostUid: user.uid,
    hostName,
    hostPhoto,
    title: title.trim() || `${hostName}'s Live`,
    active: true,
    viewers: [user.uid],
    guests: [],
    guestRequests: [],
    invitedUids: [],
    allowGuestRequests,
    created: now,
    updated: now,
  });
  return id;
};

export const setRoomAllowGuestRequests = async (
  roomId: string,
  allowGuestRequests: boolean
): Promise<{ ok: boolean; error?: string }> => {
  try {
    await updateDoc(doc(db, 'liveRooms', roomId), {
      allowGuestRequests,
      updated: Date.now(),
    });
    return { ok: true };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { ok: false, error: err.code || err.message || 'Update failed' };
  }
};

export const endLiveRoom = (roomId: string) =>
  updateDoc(doc(db, 'liveRooms', roomId), {
    active: false,
    updated: Date.now(),
  }).catch(reportError);

export const joinLiveRoomViewer = (roomId: string) => {
  const user = auth.currentUser;
  if (!user) return Promise.resolve();
  return updateDoc(doc(db, 'liveRooms', roomId), {
    viewers: arrayUnion(user.uid),
    updated: Date.now(),
  }).catch(reportError);
};

export const leaveLiveRoomViewer = (roomId: string) => {
  const user = auth.currentUser;
  if (!user) return Promise.resolve();
  return updateDoc(doc(db, 'liveRooms', roomId), {
    viewers: arrayRemove(user.uid),
    updated: Date.now(),
  }).catch(() => {});
};

const toGuestObj = (user: User, profile?: Partial<PersonProfile>): LiveGuest => ({
  uid: user.uid,
  name: profile?.name || user.displayName || 'Guest',
  photo: profile?.photo || user.photoURL || '',
  joinedAt: Date.now(),
});

export const requestGuestSeat = async (
  roomId: string,
  profile?: Partial<PersonProfile>
): Promise<{ ok: boolean; error?: string }> => {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Please sign in first.' };
  try {
    const ref = doc(db, 'liveRooms', roomId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'Room has ended.' };
    const data = snap.data() as Omit<LiveRoomDoc, 'id'>;
    if (data.allowGuestRequests === false) {
      return { ok: false, error: 'Host turned off guest requests.' };
    }
    if ((data.guests || []).some((g) => g.uid === user.uid)) return { ok: true };
    const nextReqs = (data.guestRequests || []).filter((g) => g.uid !== user.uid);
    nextReqs.push(toGuestObj(user, profile));
    await updateDoc(ref, { guestRequests: nextReqs, updated: Date.now() });
    return { ok: true };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { ok: false, error: err.code || err.message || 'Could not send request.' };
  }
};

export const cancelGuestRequest = async (
  roomId: string,
  targetUid?: string
): Promise<{ ok: boolean; error?: string }> => {
  const user = auth.currentUser;
  const uid = targetUid || user?.uid;
  if (!uid) return { ok: false, error: 'Not signed in.' };
  try {
    const ref = doc(db, 'liveRooms', roomId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'Room has ended.' };
    const data = snap.data() as Omit<LiveRoomDoc, 'id'>;
    const nextReqs = (data.guestRequests || []).filter((g) => g.uid !== uid);
    await updateDoc(ref, { guestRequests: nextReqs, updated: Date.now() });
    return { ok: true };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { ok: false, error: err.code || err.message || 'Could not update request.' };
  }
};

export const acceptGuestSeat = async (
  roomId: string,
  guest: LiveGuest
): Promise<{ ok: boolean; error?: string }> => {
  try {
    const ref = doc(db, 'liveRooms', roomId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'Room has ended.' };
    const data = snap.data() as Omit<LiveRoomDoc, 'id'>;
    const current = data.guests || [];
    if (current.some((g) => g.uid === guest.uid)) {
      await updateDoc(ref, {
        guestRequests: (data.guestRequests || []).filter((g) => g.uid !== guest.uid),
        updated: Date.now(),
      });
      return { ok: true };
    }
    if (current.length >= MAX_GUESTS) {
      return { ok: false, error: 'Guest Room is full (max 4 seats).' };
    }
    await updateDoc(ref, {
      guests: [...current, { ...guest, joinedAt: Date.now() }],
      guestRequests: (data.guestRequests || []).filter((g) => g.uid !== guest.uid),
      updated: Date.now(),
    });
    return { ok: true };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { ok: false, error: err.code || err.message || 'Could not accept guest.' };
  }
};

export const joinGuestSeatDirect = async (
  roomId: string,
  profile?: Partial<PersonProfile>
): Promise<{ ok: boolean; error?: string }> => {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Please sign in first.' };
  try {
    const ref = doc(db, 'liveRooms', roomId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'Room has ended.' };
    const data = snap.data() as Omit<LiveRoomDoc, 'id'>;
    const isInvited = (data.invitedUids || []).includes(user.uid);
    const current = data.guests || [];
    if (current.some((g) => g.uid === user.uid)) return { ok: true };
    if (!isInvited) return { ok: false, error: 'You are not invited yet.' };
    if (current.length >= MAX_GUESTS) {
      return { ok: false, error: 'Guest Room is full (max 4 seats).' };
    }
    await updateDoc(ref, {
      guests: [...current, toGuestObj(user, profile)],
      guestRequests: (data.guestRequests || []).filter((g) => g.uid !== user.uid),
      invitedUids: arrayRemove(user.uid),
      viewers: arrayUnion(user.uid),
      updated: Date.now(),
    });
    return { ok: true };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { ok: false, error: err.code || err.message || 'Could not join Guest Room.' };
  }
};

export const dismissLiveInvite = async (roomId: string) => {
  const user = auth.currentUser;
  if (!user) return;
  await updateDoc(doc(db, 'liveRooms', roomId), {
    invitedUids: arrayRemove(user.uid),
    updated: Date.now(),
  }).catch(() => {});
};

export const removeGuestSeat = async (
  roomId: string,
  targetUid: string
): Promise<{ ok: boolean; error?: string }> => {
  try {
    const ref = doc(db, 'liveRooms', roomId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'Room has ended.' };
    const data = snap.data() as Omit<LiveRoomDoc, 'id'>;
    const nextGuests = (data.guests || []).filter((g) => g.uid !== targetUid);
    await updateDoc(ref, { guests: nextGuests, updated: Date.now() });
    return { ok: true };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { ok: false, error: err.code || err.message || 'Could not remove guest.' };
  }
};

export const inviteFriendToLive = async (
  roomId: string,
  friendUid: string,
  hostName: string,
  title: string
): Promise<{ ok: boolean; error?: string; messageSent?: boolean; alreadyInvited?: boolean }> => {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Please sign in first.' };
  try {
    const ref = doc(db, 'liveRooms', roomId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'Room has ended.' };
    const data = snap.data() as Omit<LiveRoomDoc, 'id'>;
    if ((data.invitedUids || []).includes(friendUid)) {
      return { ok: true, alreadyInvited: true, messageSent: false };
    }
    await updateDoc(ref, {
      invitedUids: arrayUnion(friendUid),
      updated: Date.now(),
    });
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return {
      ok: false,
      error:
        err.code === 'permission-denied'
          ? 'Firestore rules blocked the invite on liveRooms.'
          : err.message || 'Failed to invite friend.',
    };
  }
  const inviteUrl = `${window.location.origin}/?live=${roomId}`;
  let messageSent = true;
  try {
    await addDoc(collection(db, 'messages'), {
      members: [user.uid, friendUid],
      from: user.uid,
      text: `🔴 ${hostName} invited you to join Live Guest Room "${title}": ${inviteUrl}`,
      at: Date.now(),
    });
  } catch {
    messageSent = false;
  }
  return { ok: true, messageSent };
};

export const watchLiveMessages = (
  roomId: string,
  cb: (messages: LiveMessageDoc[]) => void
) =>
  onSnapshot(
    collection(db, 'liveRooms', roomId, 'messages'),
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<LiveMessageDoc, 'id'>) }))
          .sort((a, b) => a.at - b.at)
      ),
    (err) => {
      if ((err as { code?: string })?.code === 'permission-denied') return;
      reportError(err);
    }
  );

export const sendLiveMessage = (
  roomId: string,
  profile: Partial<PersonProfile> | undefined,
  text: string
) => {
  const user = auth.currentUser;
  if (!user || !text.trim()) return Promise.resolve();
  return addDoc(collection(db, 'liveRooms', roomId, 'messages'), {
    uid: user.uid,
    name: profile?.name || user.displayName || 'User',
    photo: profile?.photo || user.photoURL || '',
    text: text.trim(),
    at: Date.now(),
  }).catch(reportError);
};

export const sendLiveSignal = (
  roomId: string,
  to: string,
  type: 'offer' | 'answer' | 'ice',
  payload: unknown
) => {
  const user = auth.currentUser;
  if (!user) return Promise.resolve();
  return addDoc(collection(db, 'liveRooms', roomId, 'signals'), {
    from: user.uid,
    to,
    type,
    payload: JSON.stringify(payload),
    at: Date.now(),
  }).catch(() => {});
};

export const watchLiveSignals = (
  roomId: string,
  myUid: string,
  onSignal: (sig: LiveSignalDoc) => void
) =>
  onSnapshot(
    query(collection(db, 'liveRooms', roomId, 'signals'), where('to', '==', myUid)),
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = {
            id: change.doc.id,
            ...(change.doc.data() as Omit<LiveSignalDoc, 'id'>),
          };
          onSignal(data);
          deleteDoc(change.doc.ref).catch(() => {});
        }
      });
    },
    () => {}
  );

export const OWNER_EMAIL = 'misganalead28@gmail.com';
export const BROKER_DEFAULT_FEE_PCT = 5;

export const getUserEmails = (user: User | null): string[] => {
  if (!user) return [];
  const emails = new Set<string>();
  if (user.email) emails.add(user.email.trim().toLowerCase());
  for (const p of user.providerData || []) {
    if (p?.email) emails.add(p.email.trim().toLowerCase());
  }
  return Array.from(emails);
};

export const isMarketAdmin = (user: User | null): boolean =>
  getUserEmails(user).includes(OWNER_EMAIL);

const makeOpaqueCode = (prefix: string): string => {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
};

export const watchHypermarketItems = (
  cb: (items: HypermarketItem[]) => void,
  onPermissionDenied?: (denied: boolean) => void
) =>
  onSnapshot(
    query(collection(db, 'hypermarketItems'), orderBy('created', 'desc'), limit(200)),
    (snap) => {
      onPermissionDenied?.(false);
      cb(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<HypermarketItem, 'id'>),
        }))
      );
    },
    (err) => {
      if ((err as { code?: string })?.code === 'permission-denied') {
        onPermissionDenied?.(true);
        cb([]);
        return;
      }
      reportError(err);
    }
  );

export const watchHypermarketOrders = (
  cb: (orders: HypermarketOrder[]) => void,
  onPermissionDenied?: (denied: boolean) => void
) =>
  onSnapshot(
    query(collection(db, 'hypermarketOrders'), orderBy('created', 'desc'), limit(200)),
    (snap) => {
      onPermissionDenied?.(false);
      cb(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<HypermarketOrder, 'id'>),
        }))
      );
    },
    (err) => {
      if ((err as { code?: string })?.code === 'permission-denied') {
        onPermissionDenied?.(true);
        cb([]);
        return;
      }
      reportError(err);
    }
  );

export interface CreateHypermarketItemInput {
  title: string;
  description: string;
  category: HypermarketCategory;
  priceEtb: number;
  unit: string;
  stock: number;
  condition: 'New' | 'Fresh Harvest' | 'Used';
  imageUrl: string;
  sellerName: string;
  sellerPhone: string;
  sellerArea: string;
  commissionRate?: number;
}

export const createHypermarketItem = async (
  input: CreateHypermarketItemInput
): Promise<{ ok: boolean; error?: string; code?: string; status?: HypermarketItem['status'] }> => {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const now = Date.now();
  const code = makeOpaqueCode('AW');
  const status: HypermarketItem['status'] = isMarketAdmin(user) ? 'approved' : 'pending';
  try {
    await addDoc(collection(db, 'hypermarketItems'), {
      code,
      title: input.title.trim(),
      description: input.description.trim(),
      category: input.category,
      priceEtb: Math.max(0, Math.round(input.priceEtb)),
      unit: input.unit.trim() || 'piece',
      stock: Math.max(1, Math.round(input.stock)),
      condition: input.condition,
      imageUrl: input.imageUrl,
      status,
      featured: false,
      commissionRate:
        typeof input.commissionRate === 'number'
          ? Math.max(0, Math.min(30, input.commissionRate))
          : BROKER_DEFAULT_FEE_PCT,
      sellerUid: user.uid,
      sellerName: input.sellerName.trim() || user.displayName || 'Seller',
      sellerPhone: input.sellerPhone.trim(),
      sellerArea: input.sellerArea.trim(),
      created: now,
      updated: now,
    });
    return { ok: true, code, status };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return {
      ok: false,
      error:
        err.code === 'permission-denied'
          ? 'Firestore rules blocked saving to hypermarketItems.'
          : err.message || 'Could not submit listing.',
    };
  }
};

export const updateHypermarketItem = async (
  itemId: string,
  patch: Partial<Omit<HypermarketItem, 'id'>>
): Promise<{ ok: boolean; error?: string }> => {
  try {
    await updateDoc(doc(db, 'hypermarketItems', itemId), {
      ...patch,
      updated: Date.now(),
    });
    return { ok: true };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { ok: false, error: err.code || err.message || 'Update failed.' };
  }
};

export const deleteHypermarketItem = async (
  itemId: string
): Promise<{ ok: boolean; error?: string }> => {
  try {
    await deleteDoc(doc(db, 'hypermarketItems', itemId));
    return { ok: true };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { ok: false, error: err.code || err.message || 'Delete failed.' };
  }
};

export interface CreateHypermarketOrderInput {
  buyerName: string;
  buyerPhone: string;
  deliveryArea: string;
  deliveryNote: string;
  paymentMethod: HypermarketPaymentMethod;
  items: HypermarketOrderItem[];
}

export const createHypermarketOrder = async (
  input: CreateHypermarketOrderInput
): Promise<{ ok: boolean; error?: string; orderCode?: string }> => {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const now = Date.now();
  const orderCode = makeOpaqueCode('VV');
  const subtotalEtb = input.items.reduce((sum, item) => sum + item.priceEtb * item.qty, 0);
  const brokerFeeEtb = Math.round(
    input.items.reduce(
      (sum, item) => sum + item.priceEtb * item.qty * ((item.commissionRate ?? BROKER_DEFAULT_FEE_PCT) / 100),
      0
    )
  );
  const totalEtb = subtotalEtb;
  const sellerPayoutEtb = Math.max(0, subtotalEtb - brokerFeeEtb);
  try {
    await addDoc(collection(db, 'hypermarketOrders'), {
      orderCode,
      buyerUid: user.uid,
      buyerName: input.buyerName.trim() || user.displayName || 'Buyer',
      buyerPhone: input.buyerPhone.trim(),
      deliveryArea: input.deliveryArea.trim(),
      deliveryNote: input.deliveryNote.trim(),
      paymentMethod: input.paymentMethod,
      items: input.items,
      subtotalEtb,
      brokerFeeEtb,
      totalEtb,
      sellerPayoutEtb,
      status: 'pending_broker',
      brokerNote: '',
      created: now,
      updated: now,
    });
    return { ok: true, orderCode };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return {
      ok: false,
      error:
        err.code === 'permission-denied'
          ? 'Firestore rules blocked saving to hypermarketOrders.'
          : err.message || 'Could not place order.',
    };
  }
};

export const updateHypermarketOrder = async (
  orderId: string,
  patch: Partial<Omit<HypermarketOrder, 'id'>>
): Promise<{ ok: boolean; error?: string }> => {
  try {
    await updateDoc(doc(db, 'hypermarketOrders', orderId), {
      ...patch,
      updated: Date.now(),
    });
    return { ok: true };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { ok: false, error: err.code || err.message || 'Order update failed.' };
  }
};

const sortNewest = <T extends { created: number }>(list: T[]): T[] =>
  [...list].sort((a, b) => b.created - a.created);

export const isAdmin = async (uid: string): Promise<boolean> =>
  (await getDoc(doc(db, 'admins', uid))).exists();

export const watchListings = (
  uid: string | undefined,
  admin: boolean,
  cb: (items: ListingDoc[]) => void,
  onError?: (err: unknown) => void
) => {
  const col = collection(db, 'listings');
  if (admin) {
    return onSnapshot(
      col,
      (snap) =>
        cb(
          sortNewest(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ListingDoc, 'id'>),
            }))
          )
        ),
      onError
    );
  }
  const buckets: ListingDoc[][] = [[], []];
  const queries = [query(col, where('status', '==', 'approved'))];
  if (uid) queries.push(query(col, where('uid', '==', uid)));
  const unsubs = queries.map((qRef, idx) =>
    onSnapshot(
      qRef,
      (snap) => {
        buckets[idx] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ListingDoc, 'id'>),
        }));
        const merged = new Map<string, ListingDoc>();
        for (const item of buckets.flat()) merged.set(item.id, item);
        cb(sortNewest(Array.from(merged.values())));
      },
      onError
    )
  );
  return () => unsubs.forEach((fn) => fn());
};

export const watchOrders = (
  uid: string,
  admin: boolean,
  cb: (orders: OrderDoc[]) => void,
  onError?: (err: unknown) => void
) => {
  const col = collection(db, 'orders');
  const target = admin ? col : query(col, where('members', 'array-contains', uid));
  return onSnapshot(
    target,
    (snap) =>
      cb(
        sortNewest(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OrderDoc, 'id'>),
          }))
        )
      ),
    onError
  );
};

export const addListing = async ({
  file,
  type,
  category,
  title,
  price,
  area,
  desc,
  phone,
}: NewListingInput): Promise<void> => {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  const photo = file ? await uploadImage(file, 'listings') : '';
  await addDoc(collection(db, 'listings'), {
    uid: user.uid,
    sellerName: user.displayName || 'User',
    type,
    category: category || 'used_goods',
    title: maskContactText(title.trim()),
    price: +price,
    area: area.trim(),
    desc: maskContactText(desc.trim()),
    phone: (phone || '').trim(),
    photo,
    status: 'pending',
    created: Date.now(),
  });
};

export const approveListing = (id: string) =>
  updateDoc(doc(db, 'listings', id), { status: 'approved' });

export const removeListing = (id: string) => deleteDoc(doc(db, 'listings', id));

export const placeOrder = (
  item: ListingDoc,
  qty: number,
  address: string,
  phone: string,
  rate: number
) => {
  const user = auth.currentUser;
  if (!user) return Promise.reject(new Error('Please sign in first.'));
  const meName = user.displayName || 'User';
  const isBuyReq = item.type === 'buy';
  const buyer = isBuyReq ? item.uid : user.uid;
  const seller = isBuyReq ? user.uid : item.uid;
  const total = item.price * qty;
  const cleanPhone = phone.trim();
  const posterPhone = (item.phone || '').trim();
  return addDoc(collection(db, 'orders'), {
    listingId: item.id,
    title: item.title,
    qty,
    total,
    fee: Math.round(total * rate * 100) / 100,
    feePaid: false,
    address,
    phone: cleanPhone,
    buyerPhone: isBuyReq ? posterPhone : cleanPhone,
    sellerPhone: isBuyReq ? cleanPhone : posterPhone,
    sellerArea: isBuyReq ? address : item.area || '',
    buyer,
    seller,
    buyerName: isBuyReq ? item.sellerName : meName,
    sellerName: isBuyReq ? meName : item.sellerName,
    members: [buyer, seller],
    createdBy: user.uid,
    status: 'new',
    dealCode: makeDealCode(),
    adminNote: '',
    contactsReleased: false,
    facilitatedBy: '',
    created: Date.now(),
  });
};

export const updateOrder = (
  id: string,
  patch: Partial<
    Pick<OrderDoc, 'status' | 'feePaid' | 'adminNote' | 'contactsReleased' | 'facilitatedBy'>
  >
) => updateDoc(doc(db, 'orders', id), patch);

export type { User };

