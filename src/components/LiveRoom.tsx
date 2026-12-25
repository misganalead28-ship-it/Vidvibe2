import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  Settings,
  Share2,
  Sparkles,
  Target,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import * as cloud from '../cloud';
import type {
  LiveGuest,
  LiveMessageDoc,
  LiveRoomDoc,
  LiveSignalDoc,
  PersonProfile,
} from '../types';
import {
  BEAUTIFY_PRESETS,
  combineCssFilters,
  LIVE_EFFECTS,
  overlayStyle,
  type BeautifyPreset,
  type LiveEffectOption,
} from './liveEffects';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 4,
};

function VideoTile({
  stream,
  name,
  photo,
  muted,
  isHost,
  isSelf,
  camOff,
  compact,
  videoFilter,
  glowOpacity,
  overlay,
  mirror,
}: {
  stream: MediaStream | null;
  name: string;
  photo?: string;
  muted?: boolean;
  isHost?: boolean;
  isSelf?: boolean;
  camOff?: boolean;
  compact?: boolean;
  videoFilter?: string;
  glowOpacity?: number;
  overlay?: LiveEffectOption['overlay'];
  mirror?: boolean;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [needsTapSound, setNeedsTapSound] = useState(false);

  const hasLiveVideo =
    !!stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled);
  const hasLiveAudio =
    !!stream && stream.getAudioTracks().some((t) => t.readyState === 'live');

  useEffect(() => {
    const el = ref.current;
    if (el) {
      if (el.srcObject !== stream) el.srcObject = stream;
      el.muted = true; // Keep video muted if separate audio element drives sound for remote peers
      if (stream) {
        el.play().catch(() => {});
      }
    }
    const ael = audioRef.current;
    if (ael && !muted && !isSelf) {
      if (ael.srcObject !== stream) ael.srcObject = stream;
      ael.muted = false;
      ael.volume = 1;
      if (stream && hasLiveAudio) {
        ael
          .play()
          .then(() => setNeedsTapSound(false))
          .catch(() => setNeedsTapSound(true));
      }
    }
  }, [stream, muted, isSelf, hasLiveAudio]);

  const enableSound = () => {
    const ael = audioRef.current;
    if (!ael) return;
    ael.muted = false;
    ael.volume = 1;
    ael
      .play()
      .then(() => setNeedsTapSound(false))
      .catch(() => {});
  };

  return (
    <div className="relative w-full h-full bg-[#121216] overflow-hidden rounded-2xl border border-white/10 flex items-center justify-center">
      {!isSelf && !muted && <audio ref={audioRef} autoPlay playsInline />}

      {stream && !camOff && hasLiveVideo ? (
        <>
          <video
            ref={ref}
            autoPlay
            playsInline
            muted
            style={{ filter: videoFilter || 'none' }}
            className={`w-full h-full object-cover ${isSelf && mirror !== false ? 'scale-x-[-1]' : ''}`}
          />
          {glowOpacity && glowOpacity > 0 ? (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `radial-gradient(circle at 50% 42%, rgba(255,244,232,${glowOpacity}), transparent 70%)`,
              }}
            />
          ) : null}
          {overlayStyle(overlay) && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={overlayStyle(overlay)!}
            />
          )}
        </>
      ) : (
        <div className="flex flex-col items-center gap-2 text-white/80">
          {photo ? (
            <img
              src={photo}
              alt={name}
              referrerPolicy="no-referrer"
              className={`${compact ? 'w-12 h-12' : 'w-20 h-20'} rounded-full object-cover border-2 border-amber-500/70`}
            />
          ) : (
            <div
              className={`${compact ? 'w-12 h-12 text-lg' : 'w-20 h-20 text-3xl'} rounded-full bg-emerald-800 text-white font-bold flex items-center justify-center border-2 border-amber-500/70`}
            >
              {name.charAt(0).toUpperCase()}
            </div>
          )}
          <span className="text-xs text-white/60">
            {camOff ? 'Camera off' : isSelf ? 'Connecting...' : hasLiveAudio ? 'Audio connected' : 'Waiting for video'}
          </span>
        </div>
      )}

      {needsTapSound && !isSelf && !muted && (
        <button
          type="button"
          onClick={enableSound}
          className="absolute top-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-slate-900 text-[10px] font-extrabold shadow-lg z-10"
        >
          <Volume2 size={12} /> Tap for sound
        </button>
      )}

      <div className="absolute left-2 bottom-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-white text-[11px] font-semibold max-w-[85%]">
        {isHost && <Crown size={11} className="text-amber-400 shrink-0" />}
        <span className="truncate">{isSelf ? `${name} (You)` : name}</span>
        {muted && !isSelf && <MicOff size={11} className="text-red-400 shrink-0" />}
      </div>
    </div>
  );
}

interface LiveRoomProps {
  me: cloud.User | null;
  profile: Partial<PersonProfile>;
  people: PersonProfile[];
  follows: string[];
  rooms: LiveRoomDoc[];
  rulesBlocked?: boolean;
  dismissedInviteIds?: string[];
  onDismissInvite?: (roomId: string) => void;
  initialRoomId: string | null;
  onClearInitialRoom: () => void;
  onClose?: () => void;
  onState: (active: boolean) => void;
  toast: (msg: string) => void;
}

const LIVE_RULES_SNIPPET = `match /liveRooms/{roomId} {
  allow read, write: if request.auth != null;
  match /{subcollection}/{docId} {
    allow read, write: if request.auth != null;
  }
}`;

export function LiveRoom({
  me,
  profile,
  people,
  follows,
  rooms,
  rulesBlocked = false,
  dismissedInviteIds = [],
  onDismissInvite,
  initialRoomId,
  onClearInitialRoom,
  onClose,
  onState,
  toast,
}: LiveRoomProps) {
  const [title, setTitle] = useState('');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [camStatus, setCamStatus] = useState<'requesting' | 'ready' | 'denied' | 'unavailable'>('requesting');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [messages, setMessages] = useState<LiveMessageDoc[]>([]);
  const [chatText, setChatText] = useState('');
  const [sheet, setSheet] = useState<'none' | 'guests' | 'invite' | 'effects' | 'settings' | 'rooms' | 'rules'>('none');
  const [inviteQuery, setInviteQuery] = useState('');
  const [error, setError] = useState('');
  const [joiningGuest, setJoiningGuest] = useState(false);
  const [beautify, setBeautify] = useState<BeautifyPreset>(BEAUTIFY_PRESETS[0]);
  const [effect, setEffect] = useState<LiveEffectOption>(LIVE_EFFECTS[0]);
  const [mirrorSelf, setMirrorSelf] = useState(true);
  const [allowGuestRequests, setAllowGuestRequests] = useState(true);
  const [liveGoal, setLiveGoal] = useState('');

  const localStreamRef = useRef<MediaStream | null>(null);
  const lobbyPreviewRef = useRef<HTMLVideoElement | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteMediaRef = useRef<Map<string, MediaStream>>(new Map());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const ignoreOfferRef = useRef<Map<string, boolean>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const seenSignalsRef = useRef<Set<string>>(new Set());
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const prevOnStageRef = useRef(false);
  const micOnRef = useRef(true);
  const onStageRef = useRef(false);
  const activeRoomIdRef = useRef<string | null>(null);

  const room = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) || null,
    [rooms, activeRoomId]
  );

  const myUid = me?.uid || '';
  const isHost = !!room && room.hostUid === myUid;
  const isGuest = !!room && (room.guests || []).some((g) => g.uid === myUid);
  const onStage = isHost || isGuest;
  const isInvited = !!room && (room.invitedUids || []).includes(myUid);
  const hasRequestedGuest =
    !!room && (room.guestRequests || []).some((g) => g.uid === myUid);

  useEffect(() => {
    onStageRef.current = onStage;
  }, [onStage]);

  useEffect(() => {
    activeRoomIdRef.current = activeRoomId;
  }, [activeRoomId]);

  const invitedRooms = useMemo(
    () =>
      myUid
        ? rooms.filter(
            (r) =>
              (r.invitedUids || []).includes(myUid) &&
              !dismissedInviteIds.includes(r.id) &&
              !(r.guests || []).some((g) => g.uid === myUid)
          )
        : [],
    [rooms, myUid, dismissedInviteIds]
  );

  useEffect(() => {
    onState(Boolean(activeRoomId && room));
    return () => onState(false);
  }, [activeRoomId, room, onState]);

  const stopLocalMedia = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    setLocalStream(null);
  }, []);

  const closeAllPeers = useCallback(() => {
    peersRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {
        // ignore
      }
    });
    peersRef.current.clear();
    remoteMediaRef.current.clear();
    makingOfferRef.current.clear();
    ignoreOfferRef.current.clear();
    pendingIceRef.current.clear();
    seenSignalsRef.current.clear();
    setRemoteStreams({});
  }, []);

  const startLocalMedia = useCallback(
    async (mode: 'user' | 'environment' = 'user'): Promise<MediaStream | null> => {
      if (localStreamRef.current) {
        setCamStatus('ready');
        return localStreamRef.current;
      }
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCamStatus('unavailable');
        setError('Camera & mic are unavailable in this browser or iframe.');
        return null;
      }
      setCamStatus('requesting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: mode },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        stream.getAudioTracks().forEach((t) => {
          t.enabled = micOnRef.current;
        });
        localStreamRef.current = stream;
        setLocalStream(stream);
        setCamOn(true);
        setCamStatus('ready');
        setError('');
        return stream;
      } catch (e) {
        const name = (e as { name?: string })?.name || '';
        const denied =
          name === 'NotAllowedError' ||
          name === 'PermissionDeniedError' ||
          name === 'SecurityError';
        setCamStatus(denied ? 'denied' : 'unavailable');
        setError(
          denied
            ? 'Camera/microphone permission was denied. Allow permissions in your browser or iframe settings.'
            : 'Camera or microphone is unavailable. Check device access and retry.'
        );
        return null;
      }
    },
    []
  );

  // Keep micOnRef synced for fresh streams
  useEffect(() => {
    micOnRef.current = micOn;
  }, [micOn]);

  // Attach background camera preview stream to the full-screen lobby video element
  useEffect(() => {
    const el = lobbyPreviewRef.current;
    if (!el || room) return;
    if (el.srcObject !== localStream) el.srcObject = localStream;
    if (localStream) el.play().catch(() => {});
  }, [localStream, room, camStatus]);

  // Start real-time camera preview immediately when entering the Live Studio lobby
  useEffect(() => {
    if (activeRoomId || room) return;
    startLocalMedia(facing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoomId, room]);

  // If opened from an invite link, banner, inbox, or chat (?live=ROOM_ID), auto-join that room (and seat if invited)
  useEffect(() => {
    if (!initialRoomId || !me) return;
    const target = rooms.find((r) => r.id === initialRoomId);
    if (target) {
      const invited = (target.invitedUids || []).includes(me.uid);
      setActiveRoomId(target.id);
      onDismissInvite?.(target.id);
      cloud.joinLiveRoomViewer(target.id);
      if (invited && !(target.guests || []).some((g) => g.uid === me.uid)) {
        cloud.joinGuestSeatDirect(target.id, profile).then((res) => {
          if (res.ok) toast('You joined the Guest Room!');
          else if (res.error) toast(res.error);
        });
      }
      onClearInitialRoom();
    }
  }, [initialRoomId, me, rooms, onClearInitialRoom, onDismissInvite, profile, toast]);

  // Acquire or release local media when stage status changes inside an active room
  useEffect(() => {
    if (!activeRoomId || !room) {
      prevOnStageRef.current = false;
      return;
    }
    if (onStage && !prevOnStageRef.current) {
      prevOnStageRef.current = true;
      startLocalMedia(facing);
    } else if (!onStage && prevOnStageRef.current) {
      prevOnStageRef.current = false;
      stopLocalMedia();
      toast('You left the guest room stage');
    }
  }, [activeRoomId, room, onStage, facing, startLocalMedia, stopLocalMedia, toast]);

  // Handle host ending the room while viewer/guest is inside
  useEffect(() => {
    if (activeRoomId && rooms.length >= 0 && !room) {
      // Wait briefly before clearing only if room disappeared after we joined
      const timer = window.setTimeout(() => {
        if (!rooms.some((r) => r.id === activeRoomId)) {
          closeAllPeers();
          stopLocalMedia();
          setActiveRoomId(null);
          setSheet('none');
          toast('Live session ended');
        }
      }, 1500);
      return () => window.clearTimeout(timer);
    }
  }, [activeRoomId, room, rooms, closeAllPeers, stopLocalMedia, toast]);

  // Subscribe to live room chat
  useEffect(() => {
    setMessages([]);
    if (!activeRoomId) return;
    return cloud.watchLiveMessages(activeRoomId, setMessages);
  }, [activeRoomId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      closeAllPeers();
      stopLocalMedia();
    };
  }, [closeAllPeers, stopLocalMedia]);

  const attachLocalTracks = useCallback((pc: RTCPeerConnection, stream: MediaStream) => {
    let changed = false;
    stream.getTracks().forEach((track) => {
      const transceivers = pc.getTransceivers();
      const matchingTransceiver = transceivers.find(
        (t) =>
          t.sender.track?.kind === track.kind ||
          t.receiver.track?.kind === track.kind
      );
      if (matchingTransceiver) {
        if (matchingTransceiver.sender.track?.id !== track.id) {
          matchingTransceiver.sender.replaceTrack(track).catch(() => {});
        }
        if (
          matchingTransceiver.direction === 'recvonly' ||
          matchingTransceiver.direction === 'inactive'
        ) {
          matchingTransceiver.direction = 'sendrecv';
          changed = true;
        }
      } else {
        pc.addTrack(track, stream);
        changed = true;
      }
    });
    return changed;
  }, []);

  const sendOffer = useCallback(
    async (roomId: string, remoteUid: string, pc: RTCPeerConnection) => {
      if (makingOfferRef.current.get(remoteUid)) return;
      if (pc.signalingState !== 'stable') return;
      try {
        makingOfferRef.current.set(remoteUid, true);
        if (onStageRef.current && localStreamRef.current) {
          attachLocalTracks(pc, localStreamRef.current);
        }
        await pc.setLocalDescription();
        if (pc.localDescription) {
          await cloud.sendLiveSignal(roomId, remoteUid, 'offer', pc.localDescription);
        }
      } catch {
        // ignore transient negotiation errors
      } finally {
        makingOfferRef.current.set(remoteUid, false);
      }
    },
    [attachLocalTracks]
  );

  const getOrCreatePeer = useCallback(
    (roomId: string, remoteUid: string): RTCPeerConnection => {
      const existing = peersRef.current.get(remoteUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);

      if (onStageRef.current && localStreamRef.current) {
        attachLocalTracks(pc, localStreamRef.current);
      }

      const publishRemoteStream = (peerStream: MediaStream) => {
        setRemoteStreams((prev) => ({
          ...prev,
          [remoteUid]: new MediaStream(peerStream.getTracks()),
        }));
      };

      pc.ontrack = (ev) => {
        let peerStream = remoteMediaRef.current.get(remoteUid);
        if (!peerStream) {
          peerStream = new MediaStream();
          remoteMediaRef.current.set(remoteUid, peerStream);
        }
        const incoming = ev.track;
        peerStream.getTracks().forEach((existingTrack) => {
          if (
            existingTrack.kind === incoming.kind &&
            existingTrack.id !== incoming.id
          ) {
            peerStream!.removeTrack(existingTrack);
          }
        });
        if (!peerStream.getTracks().some((t) => t.id === incoming.id)) {
          peerStream.addTrack(incoming);
        }
        publishRemoteStream(peerStream);
        incoming.onunmute = () => publishRemoteStream(peerStream!);
        incoming.onended = () => publishRemoteStream(peerStream!);
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          cloud.sendLiveSignal(roomId, remoteUid, 'ice', ev.candidate.toJSON());
        }
      };

      pc.onnegotiationneeded = () => {
        const curRoom = activeRoomIdRef.current || roomId;
        if (!curRoom) return;
        sendOffer(curRoom, remoteUid, pc);
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          peersRef.current.delete(remoteUid);
          remoteMediaRef.current.delete(remoteUid);
          makingOfferRef.current.delete(remoteUid);
          ignoreOfferRef.current.delete(remoteUid);
          setRemoteStreams((prev) => {
            if (!(remoteUid in prev)) return prev;
            const copy = { ...prev };
            delete copy[remoteUid];
            return copy;
          });
        }
      };

      peersRef.current.set(remoteUid, pc);
      return pc;
    },
    [attachLocalTracks, sendOffer]
  );

  // Sync tracks & renegotiate whenever localStream becomes available or user steps on stage
  useEffect(() => {
    if (!localStream || !onStage || !activeRoomId) return;
    peersRef.current.forEach((pc, remoteUid) => {
      const changed = attachLocalTracks(pc, localStream);
      if (changed && pc.signalingState === 'stable') {
        sendOffer(activeRoomId, remoteUid, pc);
      }
    });
  }, [localStream, onStage, activeRoomId, attachLocalTracks, sendOffer]);

  // Listen to WebRTC signaling messages using Perfect Negotiation so audio & video never drop on renegotiation
  useEffect(() => {
    if (!activeRoomId || !myUid) return;
    return cloud.watchLiveSignals(activeRoomId, myUid, async (sig: LiveSignalDoc) => {
      if (seenSignalsRef.current.has(sig.id)) return;
      seenSignalsRef.current.add(sig.id);
      try {
        const data = JSON.parse(sig.payload);
        const pc = getOrCreatePeer(activeRoomId, sig.from);
        const polite = myUid > sig.from;

        if (sig.type === 'offer') {
          const offerCollision =
            Boolean(makingOfferRef.current.get(sig.from)) ||
            pc.signalingState !== 'stable';
          const ignoreOffer = !polite && offerCollision;
          ignoreOfferRef.current.set(sig.from, ignoreOffer);
          if (ignoreOffer) return;

          await pc.setRemoteDescription(new RTCSessionDescription(data));
          const queued = pendingIceRef.current.get(sig.from) || [];
          pendingIceRef.current.delete(sig.from);
          for (const c of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          }
          if (onStageRef.current && localStreamRef.current) {
            attachLocalTracks(pc, localStreamRef.current);
          }
          await pc.setLocalDescription();
          if (pc.localDescription) {
            await cloud.sendLiveSignal(activeRoomId, sig.from, 'answer', pc.localDescription);
          }
        } else if (sig.type === 'answer') {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(data));
            const queued = pendingIceRef.current.get(sig.from) || [];
            pendingIceRef.current.delete(sig.from);
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
          }
        } else if (sig.type === 'ice') {
          try {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(data));
            } else {
              const list = pendingIceRef.current.get(sig.from) || [];
              list.push(data);
              pendingIceRef.current.set(sig.from, list);
            }
          } catch {
            if (!ignoreOfferRef.current.get(sig.from)) {
              // ignore stale candidate
            }
          }
        }
      } catch {
        // ignore stale signaling errors
      }
    });
  }, [activeRoomId, myUid, getOrCreatePeer, attachLocalTracks]);

  // Initiate WebRTC offers cleanly (stage peers connect bidirectionally; stage offers to viewers)
  useEffect(() => {
    if (!activeRoomId || !room || !myUid) return;
    const stageUids = [room.hostUid, ...(room.guests || []).map((g) => g.uid)];
    const viewerOnlyUids = (room.viewers || []).filter(
      (uid) => uid !== myUid && !stageUids.includes(uid)
    );
    const activeTargetSet = new Set([...stageUids, ...viewerOnlyUids]);
    activeTargetSet.delete(myUid);

    // Close peers that left
    peersRef.current.forEach((pc, uid) => {
      if (!activeTargetSet.has(uid)) {
        try {
          pc.close();
        } catch {
          // ignore
        }
        peersRef.current.delete(uid);
        remoteMediaRef.current.delete(uid);
        makingOfferRef.current.delete(uid);
        ignoreOfferRef.current.delete(uid);
        setRemoteStreams((prev) => {
          if (!(uid in prev)) return prev;
          const copy = { ...prev };
          delete copy[uid];
          return copy;
        });
      }
    });

    if (!onStage) return;

    stageUids.forEach((uid) => {
      if (uid === myUid) return;
      const alreadyExists = peersRef.current.has(uid);
      const pc = getOrCreatePeer(activeRoomId, uid);
      if (localStreamRef.current) {
        const changed = attachLocalTracks(pc, localStreamRef.current);
        if (changed && pc.signalingState === 'stable') {
          sendOffer(activeRoomId, uid, pc);
          return;
        }
      }
      if (!alreadyExists && myUid < uid) {
        sendOffer(activeRoomId, uid, pc);
      }
    });
    viewerOnlyUids.forEach((uid) => {
      if (!peersRef.current.has(uid)) {
        const pc = getOrCreatePeer(activeRoomId, uid);
        sendOffer(activeRoomId, uid, pc);
      }
    });
  }, [activeRoomId, room, myUid, onStage, getOrCreatePeer, attachLocalTracks, sendOffer]);

  const handleGoLive = async () => {
    if (!me) {
      cloud.login();
      return;
    }
    if (rulesBlocked) {
      setError('Add the liveRooms rule below in Firebase Console first, then tap Go Live.');
      return;
    }
    if (creating) return;
    setCreating(true);
    setError('');
    const stream = await startLocalMedia(facing);
    if (!stream) {
      setCreating(false);
      return;
    }
    try {
      const id = await cloud.createLiveRoom(title, profile, allowGuestRequests);
      prevOnStageRef.current = true;
      setActiveRoomId(id);
      setTitle('');
      toast('You are live!');
    } catch (e) {
      stopLocalMedia();
      const err = e as { code?: string; message?: string };
      setError(
        err.code === 'permission-denied'
          ? 'Firestore denied access to liveRooms. Add the rules shown below in Firebase Console.'
          : err.message || 'Could not start live room.'
      );
    }
    setCreating(false);
  };

  const handleJoinRoom = async (targetRoom: LiveRoomDoc, asGuest = false) => {
    if (!me) {
      cloud.login();
      return;
    }
    closeAllPeers();
    setActiveRoomId(targetRoom.id);
    setSheet('none');
    await cloud.joinLiveRoomViewer(targetRoom.id);
    if (asGuest && (targetRoom.invitedUids || []).includes(me.uid)) {
      setJoiningGuest(true);
      const res = await cloud.joinGuestSeatDirect(targetRoom.id, profile);
      setJoiningGuest(false);
      if (res.ok) toast('Joined Guest Room!');
      else toast(res.error || 'Could not join Guest Room.');
    }
  };

  const handleLeave = async () => {
    const id = activeRoomId;
    if (id && room) {
      if (isHost) await cloud.endLiveRoom(id);
      else {
        if (isGuest) await cloud.removeGuestSeat(id, myUid);
        if (hasRequestedGuest) await cloud.cancelGuestRequest(id, myUid);
        await cloud.leaveLiveRoomViewer(id);
      }
    }
    closeAllPeers();
    stopLocalMedia();
    setActiveRoomId(null);
    setSheet('none');
    setError('');
  };

  const toggleMic = () => {
    const next = !micOn;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicOn(next);
  };

  const toggleCam = () => {
    const next = !camOn;
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCamOn(next);
  };

  const flipCam = async () => {
    const nextFacing = facing === 'user' ? 'environment' : 'user';
    if (!localStreamRef.current) {
      setFacing(nextFacing);
      await startLocalMedia(nextFacing);
      return;
    }
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
        audio: false,
      });
      const newVideoTrack = nextStream.getVideoTracks()[0];
      if (!newVideoTrack) return;
      const oldTrack = localStreamRef.current.getVideoTracks()[0];
      if (oldTrack) {
        localStreamRef.current.removeTrack(oldTrack);
        oldTrack.stop();
      }
      localStreamRef.current.addTrack(newVideoTrack);
      newVideoTrack.enabled = camOn;
      peersRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) sender.replaceTrack(newVideoTrack).catch(() => {});
      });
      if (lobbyPreviewRef.current && !room) {
        lobbyPreviewRef.current.srcObject = null;
        lobbyPreviewRef.current.srcObject = localStreamRef.current;
        lobbyPreviewRef.current.play().catch(() => {});
      }
      setFacing(nextFacing);
    } catch {
      toast('Could not switch camera');
    }
  };

  const sendChat = () => {
    if (!activeRoomId || !chatText.trim()) return;
    cloud.sendLiveMessage(activeRoomId, profile, chatText.trim());
    setChatText('');
  };

  const shareInviteLink = async (roomId: string, roomTitle: string) => {
    const url = `${window.location.origin}/?live=${roomId}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'VidVibe Live',
          text: `Join my Live Guest Room "${roomTitle}" on VidVibe!`,
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
        toast('Invite link copied');
      }
    } catch (e) {
      if ((e as { name?: string })?.name !== 'AbortError') toast('Couldn’t share link');
    }
  };

  // LOBBY VIEW — Full-screen 9:16 real-time live camera background + sleek glassmorphism overlay
  if (!room) {
    return (
      <div className="relative w-full h-full bg-black text-white overflow-hidden">
        {/* Full-screen 9:16 live camera feed background */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#0e1017] via-[#1a1626] to-[#090b10]">
          {localStream && camStatus === 'ready' && (
            <video
              ref={lobbyPreviewRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                facing === 'user' && mirrorSelf ? 'scale-x-[-1]' : ''
              }`}
            />
          )}
          {/* Subtle top & bottom scrim for legible glass controls without darkening the camera */}
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/45 via-transparent to-black/60" />
        </div>

        {/* Camera permission / unavailable fallback */}
        {(camStatus === 'denied' || camStatus === 'unavailable') && (
          <div className="absolute inset-0 z-10 flex items-center justify-center px-6 pb-28">
            <div className="w-full max-w-xs rounded-3xl bg-black/45 backdrop-blur-md border border-white/15 p-5 text-center space-y-3 shadow-2xl">
              <div className="w-12 h-12 mx-auto rounded-full bg-white/10 border border-white/15 flex items-center justify-center">
                <VideoOff size={22} className="text-amber-400" />
              </div>
              <div className="space-y-1.5">
                <p className="text-sm font-extrabold">
                  ካሜራና ማይክሮፎን ፍቃድ ያስፈልጋል
                </p>
                <p className="text-xs text-white/85 leading-relaxed">
                  እባክዎ በብራውዘርዎ ወይም በ iframe ቅንብሮች የካሜራ እና ማይክሮፎን ፍቃድ ይፍቀዱ እና ድጋሚ ይሞክሩ።
                </p>
                <p className="text-[11px] text-white/65 leading-relaxed">
                  Camera or microphone access is blocked or unavailable. Please allow browser/iframe permissions and try again.
                </p>
              </div>
              <button
                type="button"
                onClick={() => startLocalMedia(facing)}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-gradient-to-r from-[#ff2d55] to-[#e11d48] text-white text-xs font-extrabold shadow-lg"
              >
                <RefreshCw size={13} /> Retry Permission
              </button>
            </div>
          </div>
        )}

        {camStatus === 'requesting' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center pb-28 pointer-events-none">
            <div className="px-4 py-2 rounded-full bg-black/35 backdrop-blur-md border border-white/15 text-xs font-semibold text-white/90">
              Starting camera...
            </div>
          </div>
        )}

        {/* Minimal transparent top bar */}
        <div className="absolute top-0 inset-x-0 z-20 flex items-center justify-between px-3.5 pt-3.5">
          <div className="flex items-center gap-2">
            {onClose && (
              <button
                type="button"
                aria-label="Close Live Studio"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-black/30 backdrop-blur-md border border-white/15 flex items-center justify-center text-white hover:bg-black/45 transition"
              >
                <X size={18} />
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/30 backdrop-blur-md border border-white/15 text-[11px] font-extrabold tracking-wide">
              <span className="w-2 h-2 rounded-full bg-[#ff2d55] animate-pulse" />
              LIVE
            </span>
          </div>

          <div className="flex items-center gap-2">
            {rulesBlocked && (
              <button
                type="button"
                onClick={() => setSheet(sheet === 'rules' ? 'none' : 'rules')}
                className="px-2.5 py-1 rounded-full bg-amber-500/25 backdrop-blur-md border border-amber-400/50 text-amber-200 text-[11px] font-bold"
              >
                Rules
              </button>
            )}
            {rooms.length > 0 && (
              <button
                type="button"
                onClick={() => setSheet(sheet === 'rooms' ? 'none' : 'rooms')}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/30 backdrop-blur-md border border-white/15 text-[11px] font-bold"
              >
                <Users size={13} />
                {rooms.length} Live
                {invitedRooms.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-[#ff2d55]" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Incoming Live Invitations in Lobby */}
        {invitedRooms.length > 0 && (
          <div className="absolute top-16 inset-x-3 z-20 space-y-1.5">
            {invitedRooms.slice(0, 2).map((r) => (
              <div
                key={r.id}
                className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-black/50 backdrop-blur-md border border-amber-400/60 shadow-xl"
              >
                <span className="w-2 h-2 rounded-full bg-[#ff2d55] animate-pulse shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-extrabold text-amber-300 uppercase">
                    Live Guest Invite
                  </p>
                  <p className="text-xs font-bold truncate">
                    {r.hostName}: {r.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onDismissInvite?.(r.id);
                    handleJoinRoom(r, true);
                  }}
                  className="px-3 py-1 rounded-full bg-amber-500 text-slate-900 text-xs font-extrabold shrink-0"
                >
                  Join
                </button>
                {onDismissInvite && (
                  <button
                    type="button"
                    aria-label="Dismiss invitation"
                    onClick={() => onDismissInvite(r.id)}
                    className="text-white/70 hover:text-white text-xs px-1 shrink-0"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Sleek glassmorphic floating control layer over the live camera */}
        <div className="absolute inset-x-3 bottom-[84px] z-20 space-y-2">
          {sheet === 'settings' && (
            <div className="rounded-2xl bg-black/40 backdrop-blur-md border border-white/15 p-3 space-y-2.5 text-xs shadow-xl">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white/95">Settings</span>
                <button
                  type="button"
                  aria-label="Close settings"
                  onClick={() => setSheet('none')}
                  className="text-white/70 hover:text-white"
                >
                  <X size={15} />
                </button>
              </div>
              <label className="flex items-center justify-between text-white/90">
                <span>Mirror front camera</span>
                <input
                  type="checkbox"
                  checked={mirrorSelf}
                  onChange={(e) => setMirrorSelf(e.target.checked)}
                />
              </label>
              <label className="flex items-center justify-between text-white/90">
                <span>Allow guest requests</span>
                <input
                  type="checkbox"
                  checked={allowGuestRequests}
                  onChange={(e) => setAllowGuestRequests(e.target.checked)}
                />
              </label>
            </div>
          )}

          {sheet === 'rules' && rulesBlocked && (
            <div className="rounded-2xl bg-black/55 backdrop-blur-md border border-amber-400/40 p-3 space-y-2 text-xs shadow-xl">
              <div className="flex items-center justify-between">
                <p className="font-extrabold text-amber-300">Enable liveRooms rules</p>
                <button
                  type="button"
                  aria-label="Close rules"
                  onClick={() => setSheet('none')}
                  className="text-white/70"
                >
                  <X size={15} />
                </button>
              </div>
              <pre className="rounded-xl bg-black/55 text-[#f7e7be] p-2.5 overflow-x-auto text-[10px] leading-relaxed">
                {LIVE_RULES_SNIPPET}
              </pre>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(LIVE_RULES_SNIPPET);
                  toast('Rules copied');
                }}
                className="px-3 py-1 rounded-full bg-amber-500 text-slate-900 font-bold text-[11px]"
              >
                Copy rules
              </button>
            </div>
          )}

          {sheet === 'rooms' && rooms.length > 0 && (
            <div className="max-h-56 overflow-y-auto rounded-2xl bg-black/45 backdrop-blur-md border border-white/15 p-3 space-y-2 shadow-xl">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold">Active Rooms</span>
                <button
                  type="button"
                  aria-label="Close active rooms"
                  onClick={() => setSheet('none')}
                  className="text-white/70"
                >
                  <X size={15} />
                </button>
              </div>
              {rooms.map((r) => {
                const invited = invitedRooms.some((ir) => ir.id === r.id);
                return (
                  <div
                    key={r.id}
                    className="flex items-center gap-2.5 p-2 rounded-xl bg-white/10 border border-white/10"
                  >
                    <div className="w-9 h-9 rounded-full bg-emerald-800 text-white font-bold flex items-center justify-center overflow-hidden shrink-0">
                      {r.hostPhoto ? (
                        <img
                          src={r.hostPhoto}
                          alt={r.hostName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        r.hostName.charAt(0)
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold truncate">{r.title}</p>
                      <p className="text-[10px] text-white/70 truncate">
                        {invited ? `${r.hostName} invited you` : `${r.hostName} · ${r.viewers?.length || 1} watching`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJoinRoom(r, invited)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                        invited ? 'bg-amber-500 text-slate-900' : 'bg-white/20 text-white'
                      }`}
                    >
                      {invited ? 'Join' : 'Watch'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Main glassmorphic controls bar: Title + Flip + Mic + Settings + Go LIVE */}
          <div className="rounded-3xl bg-black/30 backdrop-blur-md border border-white/15 p-3 space-y-2.5 shadow-[0_8px_32px_rgba(0,0,0,0.3)]">
            <input
              value={title}
              maxLength={60}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Add a title (optional)"
              className="input-glass w-full rounded-2xl px-3.5 py-2 text-sm focus:outline-none focus:border-white/40"
            />
            {error && camStatus === 'ready' && (
              <p role="alert" className="text-[11px] text-amber-300 font-semibold px-1">
                {error}
              </p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Flip camera"
                onClick={flipCam}
                className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 flex items-center justify-center shrink-0 transition"
              >
                <RefreshCw size={17} />
              </button>
              <button
                type="button"
                aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
                onClick={toggleMic}
                className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition ${
                  micOn
                    ? 'bg-white/12 hover:bg-white/20 border-white/15 text-white'
                    : 'bg-red-600/85 border-red-400/50 text-white'
                }`}
              >
                {micOn ? <Mic size={17} /> : <MicOff size={17} />}
              </button>
              <button
                type="button"
                aria-label="Settings"
                onClick={() => setSheet(sheet === 'settings' ? 'none' : 'settings')}
                className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition ${
                  sheet === 'settings'
                    ? 'bg-white/25 border-white/40 text-white'
                    : 'bg-white/12 hover:bg-white/20 border-white/15 text-white'
                }`}
              >
                <Settings size={17} />
              </button>
              <button
                type="button"
                onClick={handleGoLive}
                disabled={creating}
                className="flex-1 h-10 px-4 rounded-full bg-gradient-to-r from-[#ff2d55] to-[#e11d48] text-white text-sm font-extrabold shadow-lg disabled:opacity-60 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Radio size={15} />
                {!me ? 'Sign in to Go LIVE' : creating ? 'Starting...' : 'Go LIVE'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE LIVE ROOM
  const seats: LiveGuest[] = [
    {
      uid: room.hostUid,
      name: room.hostName,
      photo: room.hostPhoto,
      joinedAt: room.created,
    },
    ...(room.guests || []),
  ];

  const pendingRequests = room.guestRequests || [];
  const friendList = people
    .filter((p) => p.uid !== myUid)
    .filter((p) =>
      (p.name || '').toLowerCase().includes(inviteQuery.trim().toLowerCase()) ||
      (p.username || '').toLowerCase().includes(inviteQuery.trim().toLowerCase())
    )
    .sort((a, b) => {
      const aFollow = follows.includes(a.uid) ? 1 : 0;
      const bFollow = follows.includes(b.uid) ? 1 : 0;
      return bFollow - aFollow;
    });

  const openSeatCount = Math.max(0, 4 - seats.length);
  const requestsEnabled = room.allowGuestRequests !== false;
  const gridClass = seats.length <= 1 ? 'grid-cols-1' : 'grid-cols-2 grid-rows-2';

  const handleEmptySlotTap = async () => {
    if (isHost) {
      setSheet(pendingRequests.length > 0 ? 'guests' : 'invite');
      return;
    }
    if (isGuest) {
      setSheet('guests');
      return;
    }
    if (isInvited) {
      setJoiningGuest(true);
      const res = await cloud.joinGuestSeatDirect(room.id, profile);
      setJoiningGuest(false);
      if (res.ok) toast('You are live in the Guest Room!');
      else toast(res.error || 'Could not join Guest Room.');
      return;
    }
    if (hasRequestedGuest) {
      setSheet('guests');
      return;
    }
    if (!requestsEnabled) {
      toast('Host turned off guest requests.');
      return;
    }
    const res = await cloud.requestGuestSeat(room.id, profile);
    if (res.ok) toast('Guest request sent to host!');
    else toast(res.error || 'Could not send request.');
  };

  return (
    <div className="relative h-full flex flex-col bg-[#08080b] text-white overflow-hidden">
      {/* Top Room Header */}
      <div className="flex items-center gap-2 px-3 py-2 bg-black/50 backdrop-blur-sm z-10 border-b border-white/10">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-[10px] font-extrabold shrink-0">
          ● LIVE
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold truncate">{room.title}</p>
          <p className="text-[10px] text-white/65">
            {room.viewers?.length || 1} watching · {seats.length}/4 seats
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSheet(sheet === 'guests' ? 'none' : 'guests')}
          className="relative px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 shrink-0 inline-flex items-center gap-1 text-[11px] font-bold"
          aria-label="Guest Room"
        >
          <Users size={14} />
          <span>{seats.length}/4</span>
          {isHost && pendingRequests.length > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-[10px] font-extrabold flex items-center justify-center animate-pulse">
              {pendingRequests.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSheet(sheet === 'invite' ? 'none' : 'invite')}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 shrink-0"
          aria-label="Invite Friends"
        >
          <UserPlus size={16} />
        </button>
        <button
          type="button"
          onClick={handleLeave}
          className="px-2.5 py-1 rounded-full bg-red-600 text-[11px] font-bold flex items-center gap-1 shrink-0"
        >
          <PhoneOff size={12} /> {isHost ? 'End' : 'Leave'}
        </button>
      </div>

      {/* LIVE goal pill */}
      {liveGoal && (
        <div className="px-3 pt-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-bold">
            <Target size={12} /> Goal: {liveGoal}
          </div>
        </div>
      )}

      {/* Floating Guest Request Banner for Host */}
      {isHost && pendingRequests.length > 0 && (
        <div className="px-2.5 pt-2 z-10">
          {pendingRequests.slice(0, 1).map((req) => (
            <div
              key={req.uid}
              className="flex items-center gap-2 p-2 rounded-2xl bg-black/70 backdrop-blur-md border border-amber-400/60 shadow-lg"
            >
              <div className="w-8 h-8 rounded-full bg-emerald-800 text-white font-bold flex items-center justify-center overflow-hidden shrink-0 text-xs">
                {req.photo ? (
                  <img
                    src={req.photo}
                    alt={req.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  req.name.charAt(0)
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-extrabold text-amber-300 leading-tight">
                  Guest Request {pendingRequests.length > 1 ? `(${pendingRequests.length})` : ''}
                </p>
                <p className="text-xs font-semibold truncate">{req.name} wants to join</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await cloud.acceptGuestSeat(room.id, req);
                  if (res.ok) toast(`${req.name} joined the Guest Room!`);
                  else toast(res.error || 'Could not accept guest.');
                }}
                className="px-2.5 py-1 rounded-full bg-amber-500 text-slate-900 text-[11px] font-extrabold shrink-0"
              >
                Accept
              </button>
              <button
                type="button"
                onClick={async () => {
                  await cloud.cancelGuestRequest(room.id, req.uid);
                }}
                className="px-2.5 py-1 rounded-full bg-white/15 text-white text-[11px] font-bold shrink-0"
              >
                Decline
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Stage Video Grid with Empty Guest Seat Slots */}
      <div className={`flex-1 min-h-0 p-2 grid gap-2 ${gridClass}`}>
        {seats.map((seat) => {
          const self = seat.uid === myUid;
          const stream = self ? localStream : remoteStreams[seat.uid] || null;
          return (
            <VideoTile
              key={seat.uid}
              stream={stream}
              name={seat.name}
              photo={seat.photo}
              isHost={seat.uid === room.hostUid}
              isSelf={self}
              muted={self || seat.muted}
              camOff={self ? !camOn : false}
              compact={seats.length > 2}
              videoFilter={self ? combineCssFilters(effect.filter, beautify.filter) : undefined}
              glowOpacity={self ? beautify.glowOpacity : 0}
              overlay={self ? effect.overlay : undefined}
              mirror={mirrorSelf}
            />
          );
        })}

        {/* Multi-guest grid: show open seat slots directly in the 2x2 stage */}
        {seats.length >= 2 &&
          Array.from({ length: openSeatCount }).map((_, idx) => (
            <button
              key={`empty-grid-${idx}`}
              type="button"
              onClick={handleEmptySlotTap}
              className="rounded-2xl bg-white/5 hover:bg-white/10 border border-dashed border-white/25 flex flex-col items-center justify-center gap-1.5 text-white/80 transition"
            >
              <span className="w-10 h-10 rounded-full bg-white/10 border border-white/20 flex items-center justify-center">
                <UserPlus size={18} />
              </span>
              <span className="text-[11px] font-bold">
                {isHost ? 'Add Guest' : isInvited ? 'Join Seat' : 'Request Seat'}
              </span>
            </button>
          ))}
      </div>

      {/* Solo host view: clear 3-seat Guest Room strip right under host video */}
      {seats.length === 1 && (
        <div className="px-2 pb-1.5 grid grid-cols-3 gap-2">
          {Array.from({ length: 3 }).map((_, idx) => (
            <button
              key={`empty-strip-${idx}`}
              type="button"
              onClick={handleEmptySlotTap}
              className="h-14 rounded-2xl bg-white/8 hover:bg-white/15 backdrop-blur-sm border border-dashed border-white/25 flex items-center justify-center gap-1.5 text-white/85 transition"
            >
              <UserPlus size={14} className="text-amber-400 shrink-0" />
              <span className="text-[11px] font-bold truncate">
                {isHost ? `Guest ${idx + 1}` : isInvited ? 'Join Seat' : 'Join'}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Inline Effects Picker inside Active Room */}
      {onStage && sheet === 'effects' && (
        <div className="px-3 pb-1.5">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar bg-black/60 rounded-full p-1.5">
            {LIVE_EFFECTS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setEffect(opt)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                  effect.id === opt.id
                    ? 'bg-amber-500 text-slate-900'
                    : 'bg-white/15 text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Inline Quick Settings inside Active Room */}
      {onStage && sheet === 'settings' && (
        <div className="px-3 pb-1.5">
          <div className="rounded-2xl bg-black/75 border border-white/15 p-3 space-y-2 text-xs">
            <label className="flex items-center justify-between">
              <span>Mirror front camera</span>
              <input
                type="checkbox"
                checked={mirrorSelf}
                onChange={(e) => setMirrorSelf(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between">
              <span>Allow guest requests</span>
              <input
                type="checkbox"
                checked={room.allowGuestRequests !== false}
                onChange={async (e) => {
                  const next = e.target.checked;
                  setAllowGuestRequests(next);
                  const res = await cloud.setRoomAllowGuestRequests(room.id, next);
                  if (!res.ok) toast(res.error || 'Could not save setting.');
                }}
              />
            </label>
            <div className="flex items-center gap-2">
              <span className="shrink-0">LIVE goal</span>
              <input
                value={liveGoal}
                maxLength={40}
                onChange={(e) => setLiveGoal(e.target.value)}
                placeholder="e.g. 50 likes"
                className="flex-1 min-w-0 rounded-xl px-2.5 py-1 text-xs bg-white/15 text-white placeholder-white/50 border border-white/20"
              />
            </div>
          </div>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <p role="alert" className="px-3 py-1 bg-amber-500/20 text-amber-300 text-xs text-center">
          {error}
        </p>
      )}

      {/* Live Chat Messages */}
      <div className="px-3 max-h-28 overflow-y-auto space-y-1 pointer-events-auto no-scrollbar">
        {messages.slice(-20).map((m) => (
          <p key={m.id} className="text-xs leading-snug break-words">
            <span className="font-bold text-amber-400 mr-1.5">{m.name}</span>
            <span className="text-white/95">{m.text}</span>
          </p>
        ))}
        <div ref={chatEndRef} />
      </div>

      {/* Bottom Controls + Chat Input */}
      <div className="p-2.5 space-y-2 bg-black/60 backdrop-blur-sm border-t border-white/10">
        <div className="flex items-center gap-2">
          {onStage ? (
            <>
              <button
                type="button"
                aria-label={micOn ? 'Mute mic' : 'Unmute mic'}
                onClick={toggleMic}
                className={`p-2 rounded-full ${micOn ? 'bg-white/15' : 'bg-red-600'}`}
              >
                {micOn ? <Mic size={16} /> : <MicOff size={16} />}
              </button>
              <button
                type="button"
                aria-label={camOn ? 'Turn camera off' : 'Turn camera on'}
                onClick={toggleCam}
                className={`p-2 rounded-full ${camOn ? 'bg-white/15' : 'bg-red-600'}`}
              >
                {camOn ? <Video size={16} /> : <VideoOff size={16} />}
              </button>
              <button
                type="button"
                aria-label="Switch camera"
                onClick={flipCam}
                className="p-2 rounded-full bg-white/15"
              >
                <RefreshCw size={16} />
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
                className={`p-2 rounded-full ${
                  beautify.id !== 'off' ? 'bg-amber-500 text-slate-900' : 'bg-white/15'
                }`}
              >
                <Wand2 size={16} />
              </button>
              <button
                type="button"
                aria-label="Effects"
                onClick={() => setSheet(sheet === 'effects' ? 'none' : 'effects')}
                className={`p-2 rounded-full ${
                  sheet === 'effects' || effect.id !== 'none'
                    ? 'bg-amber-500 text-slate-900'
                    : 'bg-white/15'
                }`}
              >
                <Sparkles size={16} />
              </button>
              <button
                type="button"
                aria-label="Settings"
                onClick={() => setSheet(sheet === 'settings' ? 'none' : 'settings')}
                className={`p-2 rounded-full ${
                  sheet === 'settings' ? 'bg-amber-500 text-slate-900' : 'bg-white/15'
                }`}
              >
                <Settings size={16} />
              </button>
            </>
          ) : isInvited ? (
            <button
              type="button"
              disabled={joiningGuest}
              onClick={async () => {
                setJoiningGuest(true);
                const res = await cloud.joinGuestSeatDirect(room.id, profile);
                setJoiningGuest(false);
                if (res.ok) toast('You are live in the Guest Room!');
                else toast(res.error || 'Could not join Guest Room.');
              }}
              className="px-3 py-1.5 rounded-full bg-amber-500 text-slate-900 text-xs font-extrabold whitespace-nowrap shrink-0"
            >
              {joiningGuest ? 'Joining...' : 'Join Guest'}
            </button>
          ) : hasRequestedGuest ? (
            <button
              type="button"
              onClick={async () => {
                const res = await cloud.cancelGuestRequest(room.id);
                if (res.ok) toast('Request cancelled');
                else toast(res.error || 'Could not cancel request.');
              }}
              className="px-3 py-1.5 rounded-full bg-white/15 text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              Cancel Req
            </button>
          ) : requestsEnabled ? (
            <button
              type="button"
              onClick={async () => {
                const res = await cloud.requestGuestSeat(room.id, profile);
                if (res.ok) toast('Guest request sent to host!');
                else toast(res.error || 'Could not send request.');
              }}
              className="px-3 py-1.5 rounded-full bg-emerald-800 text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              Request Guest
            </button>
          ) : null}

          <input
            value={chatText}
            maxLength={200}
            onChange={(e) => setChatText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) sendChat();
            }}
            placeholder="Say something..."
            className="flex-1 min-w-0 rounded-full px-3 py-1.5 text-sm bg-white/15 text-white placeholder-white/50 border border-white/20 focus:outline-none"
          />
          <button
            type="button"
            aria-label="Send live message"
            onClick={sendChat}
            className="p-2 rounded-full bg-emerald-800 text-white shrink-0"
          >
            <Send size={15} />
          </button>
        </div>
      </div>

      {/* Guest Room Sheet */}
      {sheet === 'guests' && (
        <div
          className="absolute inset-0 z-20 flex flex-col justify-end bg-black/55"
          onClick={() => setSheet('none')}
        >
          <div
            className="max-h-[70%] flex flex-col rounded-t-3xl bg-[#faf8f5] text-[#1d1b22] p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-700 pb-2">
              <h3 className="font-extrabold">Guest Room ({seats.length}/4)</h3>
              <button aria-label="Close" onClick={() => setSheet('none')}>
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3">
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase mb-1.5">On Stage</p>
                {seats.map((seat) => (
                  <div
                    key={seat.uid}
                    className="flex items-center gap-3 py-2 border-b border-slate-700/60"
                  >
                    <div className="w-9 h-9 rounded-full bg-emerald-800 text-white font-bold flex items-center justify-center overflow-hidden shrink-0">
                      {seat.photo ? (
                        <img
                          src={seat.photo}
                          alt={seat.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        seat.name.charAt(0)
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate">
                        {seat.name} {seat.uid === room.hostUid ? '(Host)' : '(Guest)'}
                      </p>
                    </div>
                    {seat.uid !== room.hostUid && (isHost || seat.uid === myUid) && (
                      <button
                        type="button"
                        onClick={() => cloud.removeGuestSeat(room.id, seat.uid)}
                        className="px-3 py-1 rounded-full bg-slate-800 text-xs font-bold"
                      >
                        {seat.uid === myUid ? 'Leave' : 'Remove'}
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {isHost && pendingRequests.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-amber-500 uppercase mb-1.5">
                    Guest Requests ({pendingRequests.length})
                  </p>
                  {pendingRequests.map((req) => (
                    <div
                      key={req.uid}
                      className="flex items-center gap-2 py-2 border-b border-slate-700/60"
                    >
                      <p className="flex-1 text-sm font-bold truncate">{req.name}</p>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await cloud.acceptGuestSeat(room.id, req);
                          if (res.ok) toast(`${req.name} joined the Guest Room!`);
                          else toast(res.error || 'Could not accept guest.');
                        }}
                        className="px-3 py-1 rounded-full bg-amber-500 text-slate-900 text-xs font-extrabold"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => cloud.cancelGuestRequest(room.id, req.uid)}
                        className="px-3 py-1 rounded-full bg-slate-800 text-white text-xs font-bold"
                      >
                        Decline
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {isHost && openSeatCount > 0 && (
                <button
                  type="button"
                  onClick={() => setSheet('invite')}
                  className="w-full py-2.5 rounded-2xl bg-amber-500 text-slate-900 font-extrabold text-sm flex items-center justify-center gap-1.5"
                >
                  <UserPlus size={16} /> Invite Friend to Open Seat ({openSeatCount} left)
                </button>
              )}

              {!isHost && !isGuest && seats.length < 4 && (
                <button
                  type="button"
                  onClick={async () => {
                    if (isInvited) {
                      const res = await cloud.joinGuestSeatDirect(room.id, profile);
                      if (res.ok) {
                        toast('Joined Guest Room!');
                        setSheet('none');
                      } else {
                        toast(res.error || 'Could not join Guest Room.');
                      }
                    } else if (!hasRequestedGuest) {
                      const res = await cloud.requestGuestSeat(room.id, profile);
                      if (res.ok) toast('Guest request sent to host!');
                      else toast(res.error || 'Could not send request.');
                    } else {
                      await cloud.cancelGuestRequest(room.id);
                      toast('Request cancelled');
                    }
                  }}
                  className="w-full py-2.5 rounded-2xl bg-amber-500 text-slate-900 font-extrabold text-sm"
                >
                  {isInvited
                    ? 'Join Guest Room Now'
                    : hasRequestedGuest
                    ? 'Requested · Tap to Cancel'
                    : requestsEnabled
                    ? 'Request to Join Guest Room'
                    : 'Guest requests are turned off'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Friend Invitation Sheet */}
      {sheet === 'invite' && (
        <div
          className="absolute inset-0 z-20 flex flex-col justify-end bg-black/55"
          onClick={() => setSheet('none')}
        >
          <div
            className="max-h-[75%] flex flex-col rounded-t-3xl bg-[#faf8f5] text-[#1d1b22] p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-700 pb-2">
              <h3 className="font-extrabold">Invite Friends</h3>
              <button aria-label="Close" onClick={() => setSheet('none')}>
                <X size={20} />
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  const url = `${window.location.origin}/?live=${room.id}`;
                  await navigator.clipboard?.writeText(url);
                  toast('Invite link copied');
                }}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-2xl bg-slate-800 text-xs font-bold"
              >
                <Copy size={14} /> Copy link
              </button>
              <button
                type="button"
                onClick={() => shareInviteLink(room.id, room.title)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-2xl bg-amber-500 text-slate-900 text-xs font-extrabold"
              >
                <Share2 size={14} /> Share invite
              </button>
            </div>

            <input
              value={inviteQuery}
              onChange={(e) => setInviteQuery(e.target.value)}
              placeholder="Search friends..."
              className="w-full rounded-full px-4 py-2 text-sm"
            />

            <div className="flex-1 overflow-y-auto space-y-1">
              {friendList.map((p) => {
                const invited = (room.invitedUids || []).includes(p.uid);
                const onStageNow =
                  p.uid === room.hostUid || (room.guests || []).some((g) => g.uid === p.uid);
                const isFriend = follows.includes(p.uid);
                return (
                  <div
                    key={p.uid}
                    className="flex items-center gap-3 py-2 border-b border-slate-700/60"
                  >
                    <div className="w-9 h-9 rounded-full bg-emerald-800 text-white font-bold flex items-center justify-center overflow-hidden shrink-0">
                      {p.photo ? (
                        <img
                          src={p.photo}
                          alt={p.name || 'User'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        (p.name || 'U').charAt(0)
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate">{p.name || 'User'}</p>
                      <p className="text-[11px] text-slate-400">
                        {onStageNow ? 'In Guest Room' : isFriend ? 'Following' : 'Creator'}
                      </p>
                    </div>
                    {onStageNow ? (
                      <span className="px-3 py-1 rounded-full bg-emerald-800/15 text-[#3F5BD9] text-xs font-bold">
                        Live
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={invited}
                        onClick={async () => {
                          const res = await cloud.inviteFriendToLive(
                            room.id,
                            p.uid,
                            profile?.name || me?.displayName || 'Friend',
                            room.title
                          );
                          if (res.ok) {
                            toast(
                              res.messageSent
                                ? `Invited ${p.name || 'friend'}!`
                                : `Added ${p.name || 'friend'} to invite list (chat DM failed).`
                            );
                          } else {
                            toast(res.error || 'Could not send invitation.');
                          }
                        }}
                        className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 ${
                          invited
                            ? 'bg-slate-800 text-slate-400'
                            : 'bg-amber-500 text-slate-900'
                        }`}
                      >
                        {invited ? (
                          <>
                            <Check size={12} /> Invited
                          </>
                        ) : (
                          'Invite'
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
              {!friendList.length && (
                <p className="text-xs text-slate-400 text-center py-6">
                  No matching friends found.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
