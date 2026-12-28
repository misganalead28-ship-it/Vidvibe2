import { useEffect, useState, type InputHTMLAttributes } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  LogIn,
  MessageCircle,
  Phone,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import * as cloud from '../cloud';
import {
  makeDealCode,
  maskAddress,
  maskContactText,
  maskPhone,
} from '../contactMask';
import type {
  FeedPost,
  ListingDoc,
  ListingType,
  MarketCategory,
  NewListingInput,
  OrderDoc,
  OrderStatus,
} from '../types';
import birrPatternBg from '../assets/images/birr_pattern_bg_1798285858553.jpg';
import shopHeaderImg from '../assets/images/aleta_shop_header_1798285859152.jpg';

const RATE = 0.05;

const field = 'aw-input w-full rounded-xl p-3 text-base';
const goldBtn = 'aw-btn-gold px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap';
const glassCard = 'aw-glass rounded-2xl p-4 space-y-2.5 text-sm';

const STATUS: Record<OrderStatus, string> = {
  new: 'በመጠባበቅ ላይ',
  accepted: 'ተረጋግጧል',
  delivered: 'ርክክብ ላይ',
  completed: 'ተጠናቋል',
  cancelled: 'ተሰርዟል',
};

const STATUS_STYLE: Record<OrderStatus, string> = {
  new: 'bg-[#f7eed4] text-[#7a5410] border-[#d4af67]/50',
  accepted: 'bg-[#e3f3ec] text-[#0d4f3d] border-[#0d4f3d]/25',
  delivered: 'bg-[#e4f0f5] text-[#174f63] border-[#174f63]/25',
  completed: 'bg-[#0d4f3d] text-white border-[#0d4f3d]',
  cancelled: 'bg-[#fae8e6] text-[#983228] border-[#983228]/25',
};

const STATUS_HINT: Record<OrderStatus, string> = {
  new: 'ትዕዛዝዎ ደርሶናል፤ ማረጋገጫ በመጠባበቅ ላይ ነው።',
  accepted: 'ትዕዛዝዎ ተረጋግጧል፤ በሂደት ላይ ነው።',
  delivered: 'ርክክቡ ተፈጽሟል፤ ሲረከቡ ያረጋግጡ።',
  completed: 'ግብይቱ በስኬት ተጠናቋል።',
  cancelled: 'ይህ ትዕዛዝ ተሰርዟል።',
};

const FACILITATION_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'new', label: 'ተልኳል' },
  { key: 'accepted', label: 'ተረጋግጧል' },
  { key: 'delivered', label: 'ርክክብ' },
  { key: 'completed', label: 'ተጠናቋል' },
];

const STEP_INDEX: Record<OrderStatus, number> = {
  new: 0,
  accepted: 1,
  delivered: 2,
  completed: 3,
  cancelled: -1,
};

const CATEGORY_OPTIONS: [MarketCategory, string][] = [
  ['house_sale', 'የቤት ሽያጭ'],
  ['car_sale', 'የመኪና ሽያጭ'],
  ['used_goods', 'ያገለገሉ ዕቃዎች'],
  ['house_rent', 'የቤት ኪራይ'],
];

const CATEGORY_LABEL: Record<MarketCategory, string> = {
  house_sale: 'የቤት ሽያጭ',
  car_sale: 'የመኪና ሽያጭ',
  used_goods: 'ያገለገሉ ዕቃዎች',
  house_rent: 'የቤት ኪራይ',
};

const isPhone = (s: string) => /^\+?[\d\s-]{9,}$/.test(s);
const telHref = (s: string) => `tel:${s.replace(/[^\d+]/g, '')}`;
const sum = (list: OrderDoc[]) => list.reduce((n, o) => n + (o.fee || 0), 0).toFixed(2);
const formatBirr = (n: number) => n.toLocaleString('en-US');

const ADMIN_NOTE_TEMPLATES = [
  'ደውለን አረጋግጠናል · በሂደት ላይ',
  'የመገናኛ ቀጠሮ ተይዟል',
  'ክፍያ በመጠባበቅ ላይ',
  'ርክክብ ተዘጋጅቷል',
];

type MarketTab = 'sell' | 'buy' | 'deals' | 'mine' | 'admin';
type AdminView = 'deals' | 'listings' | 'videos';
type AdminDealFilter = 'open' | 'new' | 'active' | 'unpaid';

interface DealDraft {
  item: ListingDoc;
  qty: string | number;
  address: string;
  phone: string;
}

interface MarketProps {
  me: cloud.User | null;
  onChat: (uid: string) => void;
  onBack?: () => void;
  videos?: FeedPost[];
}

export default function Market({
  me,
  onChat,
  onBack,
  videos = [],
}: MarketProps) {
  const [tab, setTab] = useState<MarketTab>('sell');
  const [adminView, setAdminView] = useState<AdminView>('deals');
  const [adminDealFilter, setAdminDealFilter] = useState<AdminDealFilter>('open');
  const [adminListingFilter, setAdminListingFilter] = useState<'pending' | 'approved'>('pending');
  const [selectedAdminId, setSelectedAdminId] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | MarketCategory>('all');
  const [items, setItems] = useState<ListingDoc[]>([]);
  const [deals, setDeals] = useState<OrderDoc[]>([]);
  const [dbAdmin, setDbAdmin] = useState(false);
  const admin = dbAdmin || cloud.isMarketAdmin(me);
  const [form, setForm] = useState<NewListingInput | null>(null);
  const [postRole, setPostRole] = useState<ListingType | ''>('');
  const [deal, setDeal] = useState<DealDraft | null>(null);
  const [openedDealId, setOpenedDealId] = useState('');
  const [activeVideo, setActiveVideo] = useState<FeedPost | null>(null);
  const [q, setQ] = useState('');
  const [adminNoteDrafts, setAdminNoteDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const copyText = (key: string, value: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? '' : prev));
    }, 1800);
  };

  const fail = (e: unknown) => {
    const err = e as { code?: string; message?: string };
    setError(`ስህተት፦ ${err?.code || err?.message || 'Unknown error'}`);
  };

  useEffect(() => {
    try {
      localStorage.removeItem('vidvibe-aw-sample-deals-v1');
      localStorage.removeItem('vidvibe-aw-sample-deals-v2');
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!me) {
      setDbAdmin(false);
      return;
    }
    if (cloud.isMarketAdmin(me)) {
      setDbAdmin(false);
      return;
    }
    let active = true;
    cloud.isAdmin(me.uid).then(
      (ok) => {
        if (active) setDbAdmin(ok);
      },
      () => {
        if (active) setDbAdmin(false);
      }
    );
    return () => {
      active = false;
    };
  }, [me]);

  useEffect(() => {
    let active = true;
    let fallbackUnsub: (() => void) | null = null;
    const unsub = cloud.watchListings(me?.uid, admin, setItems, (err) => {
      const code = (err as { code?: string })?.code;
      if (admin && code === 'permission-denied' && active) {
        fallbackUnsub?.();
        fallbackUnsub = cloud.watchListings(me?.uid, false, setItems, fail);
        return;
      }
      fail(err);
    });
    return () => {
      active = false;
      unsub();
      fallbackUnsub?.();
    };
  }, [me, admin]);

  useEffect(() => {
    setDeals([]);
    if (!me) return;
    let active = true;
    let fallbackUnsub: (() => void) | null = null;
    const unsub = cloud.watchOrders(
      me.uid,
      admin,
      (next) => {
        if (!active) return;
        setDeals(next);
      },
      (err) => {
        const code = (err as { code?: string })?.code;
        if (admin && code === 'permission-denied' && active) {
          fallbackUnsub?.();
          fallbackUnsub = cloud.watchOrders(me.uid, false, setDeals, fail);
          return;
        }
        fail(err);
      }
    );
    return () => {
      active = false;
      unsub();
      fallbackUnsub?.();
    };
  }, [me, admin]);

  const run = async (fn: () => Promise<unknown>) => {
    if (!me) {
      cloud.login();
      return;
    }
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const renderInput = <T extends object, K extends keyof T>(
    state: T,
    set: (next: T) => void,
    key: K,
    label: string,
    props?: InputHTMLAttributes<HTMLInputElement>
  ) => (
    <input
      aria-label={label}
      placeholder={label}
      value={String(state[key] ?? '')}
      onChange={(e) => set({ ...state, [key]: e.target.value })}
      className={field}
      {...props}
    />
  );

  const post = () => {
    if (!form) return;
    if (!postRole) {
      setError('እባክዎ መጀመሪያ «ሻጭ» ወይም «ገዢ» መሆንዎን ይምረጡ።');
      return;
    }
    if (
      !form.title.trim() ||
      !(Number.isInteger(+form.price) && +form.price > 0) ||
      !form.area.trim() ||
      !isPhone(form.phone.trim())
    ) {
      setError('ስም፣ ዋጋ (ሙሉ ቁጥር)፣ ሰፈር እና ትክክለኛ ስልክ ቁጥር ያስገቡ።');
      return;
    }
    run(async () => {
      await cloud.addListing({ ...form, type: postRole });
      setForm(null);
      setPostRole('');
      setTab('mine');
      setNotice('ልጥፍዎ ተልኳል።');
    });
  };

  const confirm = () => {
    if (!deal) return;
    const qty = +deal.qty;
    const maxQty = deal.item.category === 'house_rent' ? 24 : 100;
    if (
      !(Number.isInteger(qty) && qty > 0 && qty <= maxQty) ||
      !deal.address.trim() ||
      !isPhone(deal.phone.trim())
    ) {
      setError('ብዛት፣ አድራሻ እና ስልክ ቁጥር ያስገቡ።');
      return;
    }

    if (!me) {
      cloud.login();
      return;
    }

    run(async () => {
      await cloud.placeOrder(deal.item, qty, deal.address.trim(), deal.phone.trim(), RATE);
      setDeal(null);
      setTab('deals');
      setNotice('ትዕዛዝዎ ተልኳል።');
    });
  };

  const updateAnyOrder = (
    o: OrderDoc,
    patch: Partial<
      Pick<OrderDoc, 'status' | 'feePaid' | 'adminNote' | 'contactsReleased' | 'facilitatedBy'>
    >
  ) => {
    const viewerUid = me?.uid || '';
    const isBuyer = !!viewerUid && o.buyer === viewerUid;
    const isParty = isBuyer || (!!viewerUid && o.seller === viewerUid);

    if (!admin) {
      const keys = Object.keys(patch);
      const onlyStatus = keys.length === 1 && keys[0] === 'status';
      const canCancelNew = isParty && o.status === 'new' && patch.status === 'cancelled';
      const canConfirmReceipt = isBuyer && o.status === 'delivered' && patch.status === 'completed';
      if (!onlyStatus || (!canCancelNew && !canConfirmReceipt)) {
        return;
      }
    }

    run(() => cloud.updateOrder(o.id, patch));
  };

  const matches = (i: ListingDoc) => {
    const catOk = catFilter === 'all' || (i.category || 'used_goods') === catFilter;
    if (!catOk) return false;
    const term = q.trim().toLowerCase();
    if (!term) return true;
    const catLabel = i.category ? CATEGORY_LABEL[i.category] : '';
    return (i.title + ' ' + i.area + ' ' + (admin ? i.sellerName : '') + ' ' + catLabel)
      .toLowerCase()
      .includes(term);
  };

  const approvedListings: ListingDoc[] = items.filter((i) => i.status === 'approved');

  const listingById = new Map<string, ListingDoc>();
  for (const l of items) listingById.set(l.id, l);

  const pendingListings = items.filter((i) => i.status !== 'approved');
  const approvedRealListings = approvedListings;

  const resolveOrderPhones = (o: OrderDoc) => {
    const linked = listingById.get(o.listingId);
    const linkedPhone = (linked?.phone || '').trim();
    const isBuyReq = linked?.type === 'buy';
    const buyerPhone =
      (o.buyerPhone || '').trim() ||
      (o.createdBy === o.buyer ? o.phone : isBuyReq ? linkedPhone : '');
    const sellerPhone =
      (o.sellerPhone || '').trim() ||
      (o.createdBy === o.seller ? o.phone : !isBuyReq ? linkedPhone : '');
    const sellerArea = (o.sellerArea || '').trim() || linked?.area || '';
    return {
      buyerPhone: buyerPhone || '',
      sellerPhone: sellerPhone || '',
      sellerArea,
    };
  };

  const renderContactActions = (
    copyKey: string,
    phone: string,
    chatUid?: string,
    canChat = false,
    accent: 'green' | 'red' = 'green'
  ) => (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      {phone && (
        <>
          <a
            href={telHref(phone)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0d4f3d] text-white text-[11px] font-bold"
          >
            <Phone size={11} />
            <span>ደውል</span>
          </a>
          <button
            type="button"
            onClick={() => copyText(copyKey, phone)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/80 border border-[#0d4f3d]/20 text-[#0d4f3d] text-[11px] font-bold"
          >
            {copiedKey === copyKey ? <Check size={11} /> : <Copy size={11} />}
            <span>{copiedKey === copyKey ? 'ተቀድቷል' : 'ቅዳ'}</span>
          </button>
        </>
      )}
      {canChat && chatUid && (
        <button
          type="button"
          onClick={() => onChat(chatUid)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border ${
            accent === 'red'
              ? 'border-[#983228]/30 text-[#983228] bg-[#fff5f4]'
              : 'border-[#0d4f3d]/25 text-[#0d4f3d] bg-white/80'
          }`}
        >
          <MessageCircle size={11} />
          <span>መልእክት</span>
        </button>
      )}
    </div>
  );

  const shown: ListingDoc[] =
    tab === 'mine'
      ? items.filter((i) => i.uid === me?.uid)
      : tab === 'admin'
      ? []
      : approvedListings.filter((i) => i.type === tab && matches(i));

  const allDeals: OrderDoc[] = [...deals].sort((a, b) => b.created - a.created);
  const myDeals = allDeals.filter((o) => !!me && o.members.includes(me.uid));
  const done = allDeals.filter((o) => o.status === 'completed');
  const newDealsCount = allDeals.filter((o) => o.status === 'new').length;
  const activeDealsCount = allDeals.filter(
    (o) => o.status === 'accepted' || o.status === 'delivered'
  ).length;
  const unpaidDoneDeals = done.filter((o) => !o.feePaid);
  const openDeals = allDeals.filter((o) => o.status !== 'completed' && o.status !== 'cancelled');
  const adminBadgeCount = openDeals.length + pendingListings.length;

  const tabs: [MarketTab, string][] = [
    ['sell', 'ግዛ'],
    ['buy', 'ሽጥ'],
    ['deals', 'ግብይቶች'],
    ['mine', 'የኔ'],
  ];

  const filteredAdminDeals = allDeals.filter((o) => {
    if (adminDealFilter === 'open') return o.status !== 'completed' && o.status !== 'cancelled';
    if (adminDealFilter === 'new') return o.status === 'new';
    if (adminDealFilter === 'active') return o.status === 'accepted' || o.status === 'delivered';
    if (adminDealFilter === 'unpaid') return o.status === 'completed' && !o.feePaid;
    return false;
  });

  const filteredAdminListings =
    adminListingFilter === 'pending' ? pendingListings : approvedRealListings;

  const filteredAdminVideos = videos;

  const activeAdminList =
    adminView === 'deals'
      ? filteredAdminDeals
      : adminView === 'listings'
      ? filteredAdminListings
      : filteredAdminVideos;

  const currentAdminIdx = Math.max(
    0,
    activeAdminList.findIndex((item) => item.id === selectedAdminId)
  );
  const selectedDeal =
    adminView === 'deals' && filteredAdminDeals.length
      ? filteredAdminDeals[currentAdminIdx] || filteredAdminDeals[0]
      : null;
  const selectedListing =
    adminView === 'listings' && filteredAdminListings.length
      ? filteredAdminListings[currentAdminIdx] || filteredAdminListings[0]
      : null;
  const selectedVideo =
    adminView === 'videos' && filteredAdminVideos.length
      ? filteredAdminVideos[currentAdminIdx] || filteredAdminVideos[0]
      : null;
  const openedDeal = openedDealId
    ? allDeals.find((o) => o.id === openedDealId) || null
    : null;

  const stepAdmin = (delta: number) => {
    if (!activeAdminList.length) return;
    const nextIdx = (currentAdminIdx + delta + activeAdminList.length) % activeAdminList.length;
    setSelectedAdminId(activeAdminList[nextIdx].id);
  };

  const dealCard = (o: OrderDoc) => {
    const viewerUid = me?.uid || '';
    const selling = !!viewerUid && o.seller === viewerUid;
    const party = !!viewerUid && (selling || o.buyer === viewerUid);
    const canSeeContacts = admin || !!o.contactsReleased;
    const code = o.dealCode || makeDealCode(o.id);
    const stepIdx = STEP_INDEX[o.status];
    const draftNote =
      adminNoteDrafts[o.id] !== undefined ? adminNoteDrafts[o.id] : o.adminNote || '';
    const resolvedPhones = resolveOrderPhones(o);

    const sellerLabel =
      canSeeContacts || selling ? o.sellerName : `የተረጋገጠ ሻጭ (${code})`;
    const buyerLabel =
      canSeeContacts || (party && !selling) ? o.buyerName : `የተረጋገጠ ገዢ (${code})`;

    const move = (s: OrderStatus, label: string) => (
      <button
        type="button"
        onClick={() =>
          updateAnyOrder(o, {
            status: s,
            ...(admin ? { facilitatedBy: me?.displayName || 'VidVibe Admin' } : {}),
          })
        }
        className={goldBtn}
      >
        {label}
      </button>
    );

    return (
      <article key={o.id} className={glassCard}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <p className="text-[11px] font-semibold text-[#3b5b50] tabular-nums">
              የግብይት ኮድ፦ {code}
            </p>
            <p className="font-bold text-[#102a22] leading-snug">
              <span className="tabular-nums">{o.qty}</span> ×{' '}
              {admin ? o.title : maskContactText(o.title)}
            </p>
          </div>
          <p className="font-extrabold text-[#0d4f3d] tabular-nums whitespace-nowrap">
            {formatBirr(o.total)} <span className="text-xs font-semibold">ብር</span>
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs text-[#2d4e43]">
            {sellerLabel} ➜ {buyerLabel}
          </p>
          <span
            className={`px-2.5 py-0.5 rounded-md border text-[11px] font-bold whitespace-nowrap ${STATUS_STYLE[o.status]}`}
          >
            {STATUS[o.status]}
          </span>
        </div>

        {/* Professional read-only order tracking timeline */}
        {o.status !== 'cancelled' && (
          <div
            aria-label={`የትዕዛዝ ሁኔታ፦ ${STATUS[o.status]}`}
            className="pt-2 pb-1 px-1"
          >
            <div className="relative flex items-start justify-between">
              <div
                aria-hidden="true"
                className="absolute top-[9px] left-[12%] right-[12%] h-[2px] bg-[#0d4f3d]/15"
              />
              {stepIdx > 0 && (
                <div
                  aria-hidden="true"
                  className="absolute top-[9px] left-[12%] h-[2px] bg-[#0d4f3d] transition-all"
                  style={{ width: `${Math.min(100, (stepIdx / (FACILITATION_STEPS.length - 1)) * 76)}%` }}
                />
              )}
              {FACILITATION_STEPS.map((st, idx) => {
                const completed = idx < stepIdx || (o.status === 'completed' && idx === stepIdx);
                const current = !completed && idx === stepIdx;
                return (
                  <div
                    key={st.key}
                    className="relative z-10 flex-1 flex flex-col items-center gap-1 text-center"
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border transition-colors ${
                        completed
                          ? 'bg-[#0d4f3d] border-[#0d4f3d] text-white'
                          : current
                          ? 'bg-white border-[#0d4f3d] text-[#0d4f3d] ring-2 ring-[#d4af67]/60'
                          : 'bg-[#f4f8f6] border-[#0d4f3d]/25 text-[#5b776d]'
                      }`}
                    >
                      {completed ? <Check size={11} strokeWidth={3} /> : idx + 1}
                    </span>
                    <span
                      className={`text-[10px] leading-tight ${
                        completed || current ? 'font-bold text-[#102a22]' : 'text-[#5b776d]'
                      }`}
                    >
                      {st.label}
                    </span>
                  </div>
                );
              })}
            </div>
            {!admin && (
              <p className="text-[11px] text-[#3b5b50] text-center pt-2">
                {STATUS_HINT[o.status]}
              </p>
            )}
          </div>
        )}
        {!admin && o.status === 'cancelled' && (
          <p className="text-[11px] text-[#983228]">{STATUS_HINT.cancelled}</p>
        )}

        {/* Admin 2-Party Contact Access Directory */}
        {admin ? (
          <div className="rounded-xl bg-white/75 border border-[#0d4f3d]/25 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-[#0d4f3d] flex items-center gap-1.5">
                <ShieldCheck size={13} />
                <span>የአስተዳደር መገናኛ መዝገብ (2 ወገኖች)</span>
              </p>
              <button
                type="button"
                onClick={() =>
                  updateAnyOrder(o, {
                    contactsReleased: !o.contactsReleased,
                    facilitatedBy: me?.displayName || 'VidVibe Admin',
                  })
                }
                className="text-[11px] font-semibold text-[#0d4f3d] underline underline-offset-2 flex items-center gap-1 shrink-0"
              >
                {o.contactsReleased ? <EyeOff size={12} /> : <Eye size={12} />}
                <span>{o.contactsReleased ? 'መረጃ ደብቅ' : 'መረጃ ግለጽ'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg bg-[#eef6f2] border border-[#0d4f3d]/15 p-2 space-y-0.5">
                <p className="text-[10px] font-bold text-[#0d4f3d]">ገዢ / ተከራይ</p>
                <p className="text-xs font-bold text-[#102a22] truncate">{o.buyerName}</p>
                <p className="text-[11px] text-[#28463c] tabular-nums select-all">
                  {resolvedPhones.buyerPhone || 'ስልክ አልተመዘገበም'}
                </p>
                <p className="text-[11px] text-[#456359] break-words">{o.address}</p>
                {renderContactActions(
                  `${o.id}-buyer`,
                  resolvedPhones.buyerPhone,
                  o.buyer,
                  o.buyer !== me?.uid,
                  'green'
                )}
              </div>

              <div className="rounded-lg bg-[#fbf2f0] border border-[#983228]/15 p-2 space-y-0.5">
                <p className="text-[10px] font-bold text-[#983228]">ሻጭ / አከራይ</p>
                <p className="text-xs font-bold text-[#102a22] truncate">{o.sellerName}</p>
                <p className="text-[11px] text-[#28463c] tabular-nums select-all">
                  {resolvedPhones.sellerPhone || 'ስልክ አልተመዘገበም'}
                </p>
                <p className="text-[11px] text-[#456359] break-words">
                  {resolvedPhones.sellerArea || 'ሰፈር አልተጠቀሰም'}
                </p>
                {renderContactActions(
                  `${o.id}-seller`,
                  resolvedPhones.sellerPhone,
                  o.seller,
                  o.seller !== me?.uid,
                  'red'
                )}
              </div>
            </div>
          </div>
        ) : canSeeContacts ? (
          <div className="rounded-xl bg-white/55 border border-[#0d4f3d]/15 px-3 py-2 space-y-1">
            <p className="text-[11px] font-bold text-[#0d4f3d] flex items-center gap-1.5">
              <ShieldCheck size={13} />
              <span>የመገናኛ መረጃ</span>
            </p>
            <p className="text-xs text-[#234339] break-words tabular-nums">
              <span className="select-all">
                {o.address} ·{' '}
                {selling
                  ? resolvedPhones.buyerPhone || o.phone
                  : resolvedPhones.sellerPhone || o.phone}
              </span>
            </p>
          </div>
        ) : (
          <p className="text-xs text-[#456359] tabular-nums">
            {maskAddress(o.address) ? `${maskAddress(o.address)} · ` : ''}
            {maskPhone(o.phone)}
          </p>
        )}

        {/* Platform Facilitation Update Note */}
        {o.adminNote && !admin && (
          <div className="rounded-xl bg-[#f7eed4]/75 border border-[#c9a24b]/35 px-3 py-2 text-xs text-[#3b2c0c] leading-relaxed">
            <span className="font-bold">የአስተዳደሩ መልእክት፦</span> {o.adminNote}
          </div>
        )}

        {admin && (
          <div className="space-y-2 pt-1">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {ADMIN_NOTE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  onClick={() =>
                    setAdminNoteDrafts((prev) => ({ ...prev, [o.id]: tpl }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#f7eed4] border border-[#c9a24b]/40 text-[10px] font-semibold text-[#3b2c0c] whitespace-nowrap shrink-0"
                >
                  {tpl}
                </button>
              ))}
            </div>
            <input
              aria-label="የአስተዳደር ማስታወሻ"
              placeholder="ለገዢና ለሻጭ የማሳለጫ መልእክት (ምሳሌ፦ ቀጠሮ ተይዟል)"
              value={draftNote}
              onChange={(e) =>
                setAdminNoteDrafts((prev) => ({ ...prev, [o.id]: e.target.value }))
              }
              className="aw-input w-full rounded-xl px-3 py-2 text-xs"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  updateAnyOrder(o, {
                    adminNote: draftNote.trim(),
                    facilitatedBy: me?.displayName || 'VidVibe Admin',
                  });
                  setNotice('የማሳለጫ መልእክቱ ተቀምጧል።');
                }}
                className="text-xs font-bold text-[#0d4f3d] underline underline-offset-2"
              >
                ማስታወሻ አስቀምጥ
              </button>
              {o.facilitatedBy && (
                <span className="text-[10px] text-[#456359]">
                  አሳላጭ፦ {o.facilitatedBy}
                </span>
              )}
            </div>
          </div>
        )}

        <div className="pt-2 border-t aw-divider flex items-center justify-between gap-2 flex-wrap">
          {admin ? (
            <p className="text-xs text-[#456359] tabular-nums">
              የአስተዳደር ኮሚሽን (5% ከሻጩ)፦ {formatBirr(o.fee)} ብር{' '}
              {o.feePaid ? '· ✓ ተከፍሏል' : ''}
            </p>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap items-center gap-2">
            {/* Admin-only workflow transition actions */}
            {admin && o.status === 'new' && move('accepted', 'አረጋግጥና አሳልጥ')}
            {admin && o.status === 'accepted' && move('delivered', 'ርክክብ ተፈጽሟል')}
            {admin && o.status === 'delivered' && move('completed', 'ግብይቱን አጠናቅቅ')}
            {admin && o.status === 'cancelled' && move('new', 'ወደ አዲስ መልስ')}
            {/* Buyer can ONLY confirm receipt after admin marks delivered */}
            {!admin && party && !selling && o.status === 'delivered' && move('completed', 'ተረክቤያለሁ')}
            {/* Buyer/seller can ONLY cancel while order is still new (pending); admin can cancel new or accepted */}
            {((admin && (o.status === 'new' || o.status === 'accepted')) ||
              (!admin && party && o.status === 'new')) && (
              <button
                type="button"
                onClick={() => updateAnyOrder(o, { status: 'cancelled' })}
                className="text-xs font-semibold text-[#983228] underline underline-offset-2 px-1 py-1"
              >
                ሰርዝ
              </button>
            )}
            {admin && o.status === 'completed' && (
              <button
                type="button"
                onClick={() => updateAnyOrder(o, { feePaid: !o.feePaid })}
                className={goldBtn}
              >
                {o.feePaid ? 'ኮሚሽን አልተከፈለም' : 'ኮሚሽን ተከፍሏል'}
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="aw-market relative h-full w-full overflow-hidden">
      {/* Stationary Ethiopian Birr banknote guilloché pattern backdrop */}
      <img
        src={birrPatternBg}
        alt=""
        aria-hidden="true"
        decoding="async"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(220, 240, 232, 0.36) 0%, rgba(235, 246, 240, 0.16) 42%, rgba(206, 230, 219, 0.42) 100%)',
        }}
      />

      {/* Scrollable Shop Content Layer */}
      <div className="relative z-10 h-full overflow-y-auto no-scrollbar pt-16 pb-6 px-3.5 space-y-4">
        {/* Hero Interior Header */}
        <div role="banner" className="aw-hero relative rounded-3xl overflow-hidden min-h-[152px] flex flex-col justify-between p-4 text-white">
          <img
            src={shopHeaderImg}
            alt="አለታ ወንዶ ኦንላይን ሃይፐር ማርኬት"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(108deg, rgba(7, 45, 34, 0.92) 0%, rgba(12, 68, 52, 0.78) 56%, rgba(12, 68, 52, 0.42) 100%)',
            }}
          />

          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                {onBack && (
                  <button
                    type="button"
                    aria-label="ወደ ፊድ ተመለስ"
                    onClick={onBack}
                    className="w-8 h-8 rounded-full bg-white/15 border border-white/30 backdrop-blur-sm flex items-center justify-center text-white shrink-0 hover:bg-white/25 transition"
                  >
                    <ArrowLeft size={16} />
                  </button>
                )}
                <p className="text-xs font-medium text-[#f0dca8] tracking-wide truncate">
                  አለታ ወንዶ · ሲዳማ ገበያ
                </p>
              </div>
              <h2
                className="text-xl font-extrabold leading-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                አለታ ወንዶ ኦንላይን ሃይፐር ማርኬት
              </h2>
            </div>

            <div className="flex flex-col items-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!me) {
                    cloud.login();
                    return;
                  }
                  setPostRole('');
                  setForm(
                    form
                      ? null
                      : {
                          type: 'sell',
                          category: 'house_sale',
                          title: '',
                          price: '',
                          area: '',
                          desc: '',
                          phone: '',
                          file: null,
                        }
                  );
                  setError('');
                  setNotice('');
                }}
                className={`${goldBtn} shrink-0 min-h-[40px] flex items-center gap-1.5`}
              >
                {form ? <X size={16} /> : <Plus size={16} />}
                <span>{form ? 'ዝጋ' : 'ለጥፍ'}</span>
              </button>
              {admin ? (
                <button
                  type="button"
                  onClick={() => {
                    setForm(null);
                    setPostRole('');
                    setDeal(null);
                    setError('');
                    if (tab === 'admin') {
                      setTab('sell');
                    } else {
                      setTab('admin');
                      setAdminView('deals');
                      setAdminDealFilter('open');
                      setSelectedAdminId('');
                    }
                  }}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0e261f]/90 border border-[#d4af67] text-[#f5e5b6] text-[11px] font-extrabold shadow-md hover:bg-[#13362c] transition"
                >
                  {tab === 'admin' ? (
                    <>
                      <ArrowLeft size={14} className="text-[#d4af67]" />
                      <span>ገበያ</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={14} className="text-[#d4af67]" />
                      <span>አስተዳደር</span>
                      {adminBadgeCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#d4af67] text-[#0e261f] text-[10px] font-extrabold leading-none tabular-nums">
                          {adminBadgeCount}
                        </span>
                      )}
                    </>
                  )}
                </button>
              ) : !me ? (
                <button
                  type="button"
                  onClick={() => cloud.login()}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#102a22] text-[11px] font-extrabold shadow-md hover:bg-[#faf8f5] transition"
                >
                  <LogIn size={13} />
                  <span>Sign in with Google</span>
                </button>
              ) : null}
            </div>
          </div>

          <div className="relative pt-4 text-xs text-[#e6f3ed]">
            <p className="text-[#f5e5b6] font-medium truncate">
              ቤት · መኪና · ያገለገሉ ዕቃዎች · የቤት ኪራይ
            </p>
          </div>
        </div>

        {!me && (
          <div className="aw-glass rounded-2xl p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#102a22]">ወደ መለያዎ ይግቡ</p>
              <p className="text-[11px] text-[#3c5a50] truncate">
                ለመለጠፍና ግብይቶችዎን ለማስተዳደር በGoogle ይግቡ
              </p>
            </div>
            <button
              type="button"
              onClick={() => cloud.login()}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#0d4f3d]/20 text-[#102a22] text-xs font-extrabold shadow-sm hover:bg-[#faf8f5] transition"
            >
              <LogIn size={14} />
              <span>Sign in with Google</span>
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="aw-glass rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#8b2b22] flex items-start justify-between gap-2"
          >
            <span>{error}</span>
            <button
              type="button"
              aria-label="ስህተቱን ዝጋ"
              onClick={() => setError('')}
              className="shrink-0 p-0.5 text-[#8b2b22]"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="aw-glass rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#0d4f3d] flex items-start justify-between gap-2"
          >
            <span>{notice}</span>
            <button
              type="button"
              aria-label="ማሳወቂያውን ዝጋ"
              onClick={() => setNotice('')}
              className="shrink-0 p-0.5 text-[#0d4f3d]"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {form ? (
          <div className="aw-glass rounded-2xl p-4 space-y-3">
            <h3 className="text-base font-bold text-[#102a22]">አዲስ የገበያ ልጥፍ</h3>

            {/* Explicit Buyer vs Seller Role Picker */}
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#102a22]">
                እርስዎ ማን ነዎት? <span className="text-[#983228]">*</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={postRole === 'sell'}
                  onClick={() => {
                    setPostRole('sell');
                    setForm({ ...form, type: 'sell' });
                    setError('');
                  }}
                  className={`rounded-xl p-2.5 border text-left transition ${
                    postRole === 'sell'
                      ? 'bg-[#0d4f3d] border-[#0d4f3d] text-white shadow-md ring-2 ring-[#d4af67]/70'
                      : 'bg-white/75 border-[#0d4f3d]/25 text-[#102a22] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm font-extrabold">
                      {form.category === 'house_rent' ? 'አከራይ' : 'ሻጭ'}
                    </span>
                    {postRole === 'sell' && <Check size={15} strokeWidth={3} />}
                  </div>
                  <p
                    className={`text-[10px] leading-snug mt-0.5 ${
                      postRole === 'sell' ? 'text-[#f0dca8]' : 'text-[#456359]'
                    }`}
                  >
                    {form.category === 'house_rent'
                      ? 'የማከራየው ቤት አለኝ'
                      : 'የምሸጠው እቃ አለኝ'}
                  </p>
                </button>

                <button
                  type="button"
                  aria-pressed={postRole === 'buy'}
                  onClick={() => {
                    setPostRole('buy');
                    setForm({ ...form, type: 'buy' });
                    setError('');
                  }}
                  className={`rounded-xl p-2.5 border text-left transition ${
                    postRole === 'buy'
                      ? 'bg-[#983228] border-[#983228] text-white shadow-md ring-2 ring-[#d4af67]/70'
                      : 'bg-white/75 border-[#983228]/25 text-[#102a22] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm font-extrabold">
                      {form.category === 'house_rent' ? 'ተከራይ' : 'ገዢ'}
                    </span>
                    {postRole === 'buy' && <Check size={15} strokeWidth={3} />}
                  </div>
                  <p
                    className={`text-[10px] leading-snug mt-0.5 ${
                      postRole === 'buy' ? 'text-[#fde6c4]' : 'text-[#456359]'
                    }`}
                  >
                    {form.category === 'house_rent'
                      ? 'ቤት መከራየት እፈልጋለሁ'
                      : 'መግዛት እፈልጋለሁ'}
                  </p>
                </button>
              </div>
            </div>

            <select
              aria-label="ምድብ"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as MarketCategory })}
              className={field}
            >
              {CATEGORY_OPTIONS.map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
            {renderInput(
              form,
              setForm,
              'title',
              postRole === 'buy'
                ? 'የሚፈልጉት ዕቃ / ቤት / መኪና'
                : 'የዕቃው / የቤቱ / የመኪናው ስም',
              { maxLength: 60 }
            )}
            {renderInput(
              form,
              setForm,
              'price',
              form.category === 'house_rent'
                ? postRole === 'buy'
                  ? 'የሚፈልጉት ወርሃዊ ኪራይ (ብር / ወር)'
                  : 'ወርሃዊ ኪራይ (ብር / ወር)'
                : postRole === 'buy'
                ? 'በጀት / የሚፈልጉት ዋጋ (ብር)'
                : 'ዋጋ (ብር)',
              {
                type: 'number',
                min: 1,
                step: 1,
              }
            )}
            {renderInput(form, setForm, 'area', 'ሰፈር / ቀበሌ', { maxLength: 60 })}
            {renderInput(form, setForm, 'phone', 'ስልክ ቁጥር', {
              inputMode: 'tel',
              maxLength: 15,
            })}
            {renderInput(form, setForm, 'desc', 'መግለጫ', { maxLength: 200 })}
            <input
              type="file"
              accept="image/*"
              aria-label="ፎቶ"
              onChange={(e) => setForm({ ...form, file: e.target.files?.[0] || null })}
              className={field}
            />
            <p className="text-xs text-[#3b594f] leading-relaxed">
              ልጥፍዎ ከተረጋገጠ በኋላ በገበያው ላይ ይታያል።
            </p>
            <button
              type="button"
              onClick={post}
              disabled={busy}
              className={`${goldBtn} w-full min-h-[44px] disabled:opacity-60`}
            >
              {busy
                ? 'በመለጠፍ ላይ...'
                : postRole === 'sell'
                ? form.category === 'house_rent'
                  ? 'እንደ አከራይ ለጥፍ'
                  : 'እንደ ሻጭ ለጥፍ'
                : postRole === 'buy'
                ? form.category === 'house_rent'
                  ? 'እንደ ተከራይ ለጥፍ'
                  : 'እንደ ገዢ ለጥፍ'
                : 'ለጥፍ (ሻጭ / ገዢ ይምረጡ)'}
            </button>
          </div>
        ) : (
          <>
            {/* Frosted Glass Segmented Navigation Tabs (hidden in Admin focus mode) */}
            {tab !== 'admin' && (
              <div className="aw-glass-subtle rounded-2xl p-1 flex gap-1 overflow-x-auto no-scrollbar">
                {tabs.map(([k, label]) => {
                  const active = tab === k;
                  const activeCls = k === 'buy' ? 'aw-btn-buy' : 'aw-btn-sell';
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setTab(k);
                        setDeal(null);
                        setError('');
                      }}
                      className={`flex-1 min-w-fit shrink-0 min-h-[40px] py-2 px-2.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition ${
                        active ? activeCls : 'text-[#1b3d33] hover:bg-white/40'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'deals' ? (
              <div className="space-y-3">
                {myDeals.length > 0 ? (
                  <div className="aw-glass rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#0d4f3d]/[0.08] border-b border-[#0d4f3d]/15 text-[10px] font-bold text-[#0d4f3d]">
                            <th className="hidden sm:table-cell py-2.5 pl-3 pr-2 whitespace-nowrap">
                              ኮድ
                            </th>
                            <th className="py-2.5 pl-3 sm:pl-2 pr-2">እቃ</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">
                              ዋጋ (ብር)
                            </th>
                            <th className="py-2.5 px-2 text-center whitespace-nowrap">
                              ሁኔታ
                            </th>
                            <th className="py-2.5 pl-1 pr-2.5 text-right whitespace-nowrap">
                              <span className="sr-only">ክፈት</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#0d4f3d]/10 text-xs">
                          {myDeals.map((o) => {
                            const code = o.dealCode || makeDealCode(o.id);
                            const titleText = admin
                              ? o.title
                              : maskContactText(o.title);
                            return (
                              <tr
                                key={o.id}
                                onClick={() => setOpenedDealId(o.id)}
                                className="hover:bg-white/50 active:bg-white/65 transition-colors cursor-pointer"
                              >
                                <td className="hidden sm:table-cell py-2.5 pl-3 pr-2 text-[11px] font-mono font-semibold text-[#3b5b50] whitespace-nowrap align-middle">
                                  {code}
                                </td>
                                <td className="py-2.5 pl-3 sm:pl-2 pr-2 max-w-[130px] sm:max-w-[200px] align-middle">
                                  <p className="font-bold text-[#102a22] text-[11px] leading-snug truncate">
                                    {titleText}
                                  </p>
                                  <p className="text-[10px] text-[#456359] tabular-nums sm:hidden truncate">
                                    {code} · {o.qty}×
                                  </p>
                                  <p className="hidden sm:block text-[10px] text-[#456359] tabular-nums">
                                    ብዛት፦ {o.qty}
                                  </p>
                                </td>
                                <td className="py-2.5 px-2 text-right font-extrabold text-[#0d4f3d] text-[11px] tabular-nums whitespace-nowrap align-middle">
                                  {formatBirr(o.total)}
                                </td>
                                <td className="py-2.5 px-1.5 text-center align-middle">
                                  <span
                                    className={`inline-block px-1.5 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap ${STATUS_STYLE[o.status]}`}
                                  >
                                    {STATUS[o.status]}
                                  </span>
                                </td>
                                <td className="py-2.5 pl-1 pr-2.5 text-right align-middle whitespace-nowrap">
                                  <button
                                    type="button"
                                    aria-label={`${titleText} ዝርዝር ክፈት`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenedDealId(o.id);
                                    }}
                                    className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg bg-[#0d4f3d] text-white text-[10px] font-bold shadow-sm hover:bg-[#093b2d] active:scale-95 transition whitespace-nowrap"
                                  >
                                    <span>ክፈት</span>
                                    <ChevronRight size={12} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="aw-glass rounded-2xl p-8 text-center space-y-2">
                    <p className="font-bold text-[#102a22]">እስካሁን ግብይት የለም።</p>
                    <p className="text-xs text-[#3c5a50]">
                      ከ «ግዛ / ተከራይ» ወይም «ሽጥ / አከራይ» ትዕዛዝ ሲያደርጉ እዚህ ይታያል።
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {tab === 'admin' && (
                  <div className="space-y-3">
                    <div className={`${glassCard} space-y-2.5`}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-sm text-[#102a22] flex items-center gap-1.5">
                          <ShieldCheck size={15} className="text-[#0d4f3d]" />
                          <span>አስተዳደር</span>
                        </p>
                        <p className="text-[11px] font-semibold text-[#3b5b50] tabular-nums">
                          አዲስ {newDealsCount} · በሂደት {activeDealsCount} · የሚጸድቁ {pendingListings.length}
                        </p>
                      </div>

                      <div className="aw-glass-subtle rounded-xl p-1 flex gap-1">
                        {(
                          [
                            ['deals', `ግብይቶች (${openDeals.length})`],
                            ['listings', `ልጥፎች (${pendingListings.length})`],
                            ['videos', `ቪዲዮዎች (${videos.length})`],
                          ] as [AdminView, string][]
                        ).map(([viewKey, label]) => (
                          <button
                            key={viewKey}
                            type="button"
                            onClick={() => {
                              setAdminView(viewKey);
                              setSelectedAdminId('');
                            }}
                            className={`flex-1 min-h-[38px] py-1.5 px-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition ${
                              adminView === viewKey
                                ? 'aw-btn-sell'
                                : 'text-[#1b3d33] hover:bg-white/40'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      {adminView === 'deals' && (
                        <select
                          aria-label="የግብይት ማጣሪያ"
                          value={adminDealFilter}
                          onChange={(e) => {
                            setAdminDealFilter(e.target.value as AdminDealFilter);
                            setSelectedAdminId('');
                          }}
                          className={`${field} text-xs py-2 min-h-[40px]`}
                        >
                          <option value="open">ንቁ ስራዎች ({openDeals.length})</option>
                          <option value="new">አዲስ ትዕዛዝ ({newDealsCount})</option>
                          <option value="active">እየተሳለጠ ({activeDealsCount})</option>
                          <option value="unpaid">
                            ያልተከፈለ ኮሚሽን ({unpaidDoneDeals.length})
                          </option>
                        </select>
                      )}

                      {adminView === 'listings' && (
                        <select
                          aria-label="የልጥፍ ማጣሪያ"
                          value={adminListingFilter}
                          onChange={(e) => {
                            setAdminListingFilter(e.target.value as 'pending' | 'approved');
                            setSelectedAdminId('');
                          }}
                          className={`${field} text-xs py-2 min-h-[40px]`}
                        >
                          <option value="pending">የሚጸድቁ ({pendingListings.length})</option>
                          <option value="approved">የጸደቁ ({approvedRealListings.length})</option>
                        </select>
                      )}

                      {activeAdminList.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="ቀዳሚ ስራ"
                            onClick={() => stepAdmin(-1)}
                            disabled={activeAdminList.length <= 1}
                            className="shrink-0 w-9 h-10 rounded-xl aw-glass-subtle flex items-center justify-center text-[#0d4f3d] disabled:opacity-40"
                          >
                            <ChevronLeft size={18} />
                          </button>
                          <select
                            aria-label="ስራ ይምረጡ"
                            value={
                              selectedDeal?.id ||
                              selectedListing?.id ||
                              selectedVideo?.id ||
                              ''
                            }
                            onChange={(e) => setSelectedAdminId(e.target.value)}
                            className={`${field} flex-1 min-w-0 text-xs py-2 min-h-[40px]`}
                          >
                            {adminView === 'deals' &&
                              filteredAdminDeals.map((o, idx) => {
                                const code = o.dealCode || makeDealCode(o.id);
                                return (
                                  <option key={o.id} value={o.id}>
                                    {idx + 1}/{filteredAdminDeals.length} · {code} — {o.title} ({STATUS[o.status]})
                                  </option>
                                );
                              })}
                            {adminView === 'listings' &&
                              filteredAdminListings.map((i, idx) => (
                                <option key={i.id} value={i.id}>
                                  {idx + 1}/{filteredAdminListings.length} · {i.title} ({formatBirr(i.price)} ብር)
                                </option>
                              ))}
                            {adminView === 'videos' &&
                              filteredAdminVideos.map((v, idx) => (
                                <option key={v.id} value={v.id}>
                                  {idx + 1}/{filteredAdminVideos.length} · {v.creator}
                                  {v.caption ? ` — ${v.caption.slice(0, 32)}` : ''}
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            aria-label="ቀጣይ ስራ"
                            onClick={() => stepAdmin(1)}
                            disabled={activeAdminList.length <= 1}
                            className="shrink-0 w-9 h-10 rounded-xl aw-glass-subtle flex items-center justify-center text-[#0d4f3d] disabled:opacity-40"
                          >
                            <ChevronRight size={18} />
                          </button>
                        </div>
                      )}
                    </div>

                    {adminView === 'deals' &&
                      (selectedDeal ? (
                        dealCard(selectedDeal)
                      ) : (
                        <div className="aw-glass rounded-2xl p-6 text-center text-xs text-[#3b5b50]">
                          ምንም የሚጠበቅ ግብይት የለም።
                        </div>
                      ))}

                    {adminView === 'listings' &&
                      (selectedListing ? (
                        <article key={selectedListing.id} className={glassCard}>
                          <div className="flex gap-3 items-start">
                            {selectedListing.photo ? (
                              <img
                                src={selectedListing.photo}
                                alt={selectedListing.title}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-16 h-16 rounded-xl object-cover shrink-0 border border-white/80"
                              />
                            ) : (
                              <div className="w-16 h-16 rounded-xl shrink-0 flex items-center justify-center bg-gradient-to-br from-[#d9ede5] to-[#b8d8cb] text-[#0d4f3d]">
                                <Store size={20} />
                              </div>
                            )}
                            <div className="flex-1 min-w-0 space-y-0.5">
                              <p className="text-[11px] text-[#3b5b50]">
                                {selectedListing.category
                                  ? `${CATEGORY_LABEL[selectedListing.category]} · `
                                  : ''}
                                {selectedListing.type === 'sell' ? 'ሻጭ/አከራይ' : 'ገዢ/ተከራይ'} ·{' '}
                                {selectedListing.area}
                              </p>
                              <h3 className="font-bold text-sm text-[#102a22] break-words">
                                {selectedListing.title}
                              </h3>
                              <p className="text-sm font-extrabold text-[#0d4f3d] tabular-nums">
                                {formatBirr(selectedListing.price)} ብር
                              </p>
                            </div>
                          </div>
                          {selectedListing.desc && (
                            <p className="text-xs text-[#28463c] break-words">
                              {selectedListing.desc}
                            </p>
                          )}
                          <div className="rounded-xl bg-white/75 border border-[#0d4f3d]/20 p-2.5 space-y-1">
                            <p className="text-[11px] font-bold text-[#0d4f3d]">
                              የአስተዳደር መገናኛ፦ {selectedListing.sellerName}
                            </p>
                            <p className="text-xs text-[#28463c] tabular-nums select-all">
                              {selectedListing.phone || 'ስልክ አልተመዘገበም'} · {selectedListing.area}
                            </p>
                            {renderContactActions(
                              `adm-list-${selectedListing.id}`,
                              selectedListing.phone || '',
                              selectedListing.uid,
                              selectedListing.uid !== me?.uid,
                              'green'
                            )}
                          </div>
                          <div className="flex items-center gap-3 pt-1">
                            {selectedListing.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => run(() => cloud.approveListing(selectedListing.id))}
                                className={goldBtn}
                              >
                                አጽድቅ
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => run(() => cloud.removeListing(selectedListing.id))}
                              className="text-xs font-semibold text-[#983228] underline underline-offset-2"
                            >
                              አጥፋ
                            </button>
                          </div>
                        </article>
                      ) : (
                        <div className="aw-glass rounded-2xl p-6 text-center text-xs text-[#3b5b50]">
                          ምንም የሚጠበቅ ልጥፍ የለም።
                        </div>
                      ))}

                    {adminView === 'videos' &&
                      (selectedVideo ? (
                        <article key={selectedVideo.id} className={glassCard}>
                          <div className="flex gap-3 items-start">
                            <button
                              type="button"
                              onClick={() => setActiveVideo(selectedVideo)}
                              className="relative w-16 h-20 rounded-xl overflow-hidden shrink-0 bg-black border border-white/70"
                            >
                              {selectedVideo.kind === 'image' ? (
                                <img
                                  src={selectedVideo.src}
                                  alt={selectedVideo.caption || selectedVideo.creator}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <video
                                  src={selectedVideo.src}
                                  muted
                                  playsInline
                                  preload="none"
                                  className="w-full h-full object-cover"
                                />
                              )}
                              <span className="absolute inset-0 bg-black/25 flex items-center justify-center text-white">
                                <Play size={14} fill="white" />
                              </span>
                            </button>
                            <div className="flex-1 min-w-0 space-y-1">
                              <p className="text-xs font-bold text-[#102a22] truncate">
                                {selectedVideo.creator}
                              </p>
                              {selectedVideo.caption && (
                                <p className="text-xs text-[#28463c] line-clamp-3 break-words">
                                  {selectedVideo.caption}
                                </p>
                              )}
                              <p className="text-xs font-semibold text-[#0d4f3d] tabular-nums select-all">
                                {selectedVideo.phone || 'ስልክ አልተመዘገበም'}
                              </p>
                              {renderContactActions(
                                `adm-vid-${selectedVideo.id}`,
                                selectedVideo.phone || '',
                                selectedVideo.uid,
                                !!selectedVideo.uid && selectedVideo.uid !== me?.uid,
                                'green'
                              )}
                            </div>
                          </div>
                        </article>
                      ) : (
                        <div className="aw-glass rounded-2xl p-6 text-center text-xs text-[#3b5b50]">
                          የገበያ ቪዲዮ የለም።
                        </div>
                      ))}
                  </div>
                )}

                {(tab === 'sell' || tab === 'buy') && (
                  <div className="space-y-2.5">
                    {videos.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <h3 className="text-xs font-bold text-[#0d4f3d]">
                            የገበያ ቪዲዮዎች <span className="tabular-nums text-[#3b5b50]">· {videos.length}</span>
                          </h3>
                        </div>
                        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                          {videos.map((v, idx) => (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => setActiveVideo(v)}
                              className="relative w-28 aspect-[9/14] rounded-2xl overflow-hidden shrink-0 bg-black border border-white/75 shadow-md text-left group"
                            >
                              {v.kind === 'image' ? (
                                <img
                                  src={v.src}
                                  alt={v.caption || v.creator}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <video
                                  src={v.src}
                                  muted
                                  playsInline
                                  preload={idx < 2 ? 'metadata' : 'none'}
                                  className="w-full h-full object-cover"
                                />
                              )}
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                              {v.kind !== 'image' && (
                                <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/50 backdrop-blur-sm border border-white/30 flex items-center justify-center text-white">
                                  <Play size={13} fill="white" />
                                </span>
                              )}
                              <div className="absolute inset-x-0 bottom-0 p-2 text-white">
                                <p className="text-[11px] font-bold truncate">
                                  {admin ? v.creator : 'የተረጋገጠ አቅራቢ'}
                                </p>
                                {v.caption && (
                                  <p className="text-[10px] text-white/85 truncate">
                                    {admin ? v.caption : maskContactText(v.caption)}
                                  </p>
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Single-row category filter bar */}
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {(
                        [['all', 'ሁሉም'], ...CATEGORY_OPTIONS] as ['all' | MarketCategory, string][]
                      ).map(([key, label]) => {
                        const selected = catFilter === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              setCatFilter(key);
                              setDeal(null);
                            }}
                            className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[38px] transition ${
                              selected
                                ? 'aw-btn-sell'
                                : 'aw-glass-subtle text-[#15362c] hover:bg-white/60'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative">
                      <Search
                        size={17}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#3a594f] pointer-events-none"
                      />
                      <input
                        aria-label="ፈልግ"
                        placeholder="ቤት፣ መኪና፣ ያገለገሉ ዕቃዎች ወይም ሰፈር ይፈልጉ"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        className="aw-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm min-h-[44px]"
                      />
                    </div>
                  </div>
                )}

                {shown.map((i) => {
                  const isRent = i.category === 'house_rent';
                  const catText = i.category ? CATEGORY_LABEL[i.category] : '';
                  const ctaLabel =
                    tab === 'sell'
                      ? isRent
                        ? 'ተከራይ'
                        : 'ግዛ'
                      : isRent
                      ? 'አከራይ'
                      : 'ሽጥ';

                  return (
                    <article key={i.id} className={glassCard}>
                      <div className="flex gap-3 items-start">
                        {i.photo ? (
                          <img
                            src={i.photo}
                            alt={i.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-20 h-20 rounded-xl object-cover shrink-0 border border-white/80 shadow-sm"
                          />
                        ) : (
                          <div className="w-20 h-20 rounded-xl shrink-0 flex items-center justify-center bg-gradient-to-br from-[#d9ede5] to-[#b8d8cb] border border-white/80 text-[#0d4f3d]">
                            <Store size={24} />
                          </div>
                        )}

                        <div className="flex-1 min-w-0 space-y-1">
                          <p className="text-xs text-[#3b5b50] truncate">
                            {catText ? `${catText} · ` : ''}
                            {i.area}
                          </p>
                          <h3 className="font-bold text-[#102a22] text-sm leading-snug break-words">
                            {admin ? i.title : maskContactText(i.title)}
                          </h3>
                          <p className="text-lg font-extrabold text-[#0d4f3d] tabular-nums">
                            {formatBirr(i.price)}{' '}
                            <span className="text-xs font-semibold text-[#315046]">
                              {isRent ? 'ብር / ወር' : 'ብር'}
                            </span>
                          </p>
                        </div>

                        {(tab === 'sell' || tab === 'buy') && i.uid !== me?.uid && (
                          <button
                            type="button"
                            onClick={() => {
                              if (me) {
                                setDeal({ item: i, qty: 1, address: '', phone: '' });
                                setError('');
                                return;
                              }
                              cloud.login();
                            }}
                            className={`self-center min-h-[40px] px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 ${
                              tab === 'sell' ? 'aw-btn-sell' : 'aw-btn-buy'
                            }`}
                          >
                            {ctaLabel}
                          </button>
                        )}
                      </div>

                      {i.desc && (
                        <p className="text-xs text-[#28463c] leading-relaxed break-words">
                          {admin ? i.desc : maskContactText(i.desc)}
                        </p>
                      )}

                      {admin ? (
                        <div className="rounded-xl bg-white/70 border border-[#0d4f3d]/20 px-3 py-2 space-y-1">
                          <p className="text-[11px] font-bold text-[#0d4f3d]">
                            የአስተዳደር እይታ፦ {i.sellerName}
                          </p>
                          <p className="text-xs text-[#28463c] tabular-nums select-all">
                            {i.phone || 'ስልክ አልተመዘገበም'} · {i.area}
                          </p>
                          {renderContactActions(
                            `list-${i.id}`,
                            i.phone || '',
                            i.uid,
                            i.uid !== me?.uid,
                            'green'
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-[#456359]">
                          {i.uid === me?.uid
                            ? `${i.sellerName}${i.phone ? ` · ${i.phone}` : ''}`
                            : i.type === 'sell'
                            ? i.category === 'house_rent'
                              ? 'የተረጋገጠ አከራይ'
                              : 'የተረጋገጠ ሻጭ'
                            : i.category === 'house_rent'
                            ? 'የተረጋገጠ ተከራይ'
                            : 'የተረጋገጠ ገዢ'}
                        </p>
                      )}

                      {tab === 'mine' && (
                        <p className="text-xs font-semibold text-[#8a6420]">
                          {i.status === 'approved' ? 'ጸድቋል' : 'ማጽደቅ በመጠባበቅ ላይ'}
                        </p>
                      )}

                      {(tab === 'admin' || i.uid === me?.uid || admin) && (
                        <div className="flex items-center gap-3 pt-1">
                          {tab === 'admin' && (
                            <button
                              type="button"
                              onClick={() => run(() => cloud.approveListing(i.id))}
                              className={goldBtn}
                            >
                              አጽድቅ
                            </button>
                          )}
                          {(i.uid === me?.uid || admin) && (
                            <button
                              type="button"
                              onClick={() => run(() => cloud.removeListing(i.id))}
                              className="text-xs font-semibold text-[#983228] underline underline-offset-2"
                            >
                              አጥፋ
                            </button>
                          )}
                        </div>
                      )}

                      {deal?.item.id === i.id && (
                        <div className="space-y-2.5 pt-3 mt-1 border-t aw-divider">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold text-[#102a22]">
                              {isRent
                                ? i.type === 'sell'
                                  ? 'የቤት ኪራይ ጥያቄ'
                                  : 'የቤት ማከራየት ጥያቄ'
                                : i.type === 'sell'
                                ? 'የግዢ ትዕዛዝ'
                                : 'የመሸጥ ጥያቄ'}
                            </p>
                            <button
                              type="button"
                              onClick={() => setDeal(null)}
                              className="text-xs text-[#3b5b50] underline underline-offset-2"
                            >
                              ዝጋ
                            </button>
                          </div>
                          {renderInput(
                            deal,
                            setDeal,
                            'qty',
                            isRent ? 'የወራት ብዛት' : 'ብዛት',
                            {
                              type: 'number',
                              min: 1,
                              max: isRent ? 24 : 100,
                            }
                          )}
                          {renderInput(deal, setDeal, 'address', 'አድራሻ (ሰፈር / ምልክት)', {
                            maxLength: 120,
                          })}
                          {renderInput(deal, setDeal, 'phone', 'ስልክ ቁጥር', {
                            inputMode: 'tel',
                            maxLength: 15,
                          })}
                          <div className="flex items-center justify-between text-xs text-[#28463c] tabular-nums">
                            <span>
                              ጠቅላላ{isRent ? ` (${+deal.qty || 0} ወር)` : ''}፦{' '}
                              <b className="text-sm text-[#0d4f3d]">
                                {formatBirr(i.price * (+deal.qty || 0))} ብር
                              </b>
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={confirm}
                            disabled={busy}
                            className={`${goldBtn} w-full min-h-[44px] disabled:opacity-60`}
                          >
                            ትዕዛዝ አረጋግጥ
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}

                {tab !== 'admin' && !shown.length && (
                  <div className="aw-glass rounded-2xl p-8 text-center">
                    <p className="text-sm font-medium text-[#3b5b50]">ምንም የለም።</p>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {activeVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeVideo.caption || activeVideo.creator}
          className="fixed inset-0 z-50 bg-black/90 flex flex-col justify-center items-center p-3"
          onClick={() => setActiveVideo(null)}
        >
          <div
            className="relative w-full max-w-md max-h-[85dvh] rounded-3xl overflow-hidden bg-black shadow-2xl border border-white/20"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="ዝጋ"
              onClick={() => setActiveVideo(null)}
              className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-black/55 backdrop-blur-sm border border-white/30 text-white flex items-center justify-center"
            >
              <X size={18} />
            </button>

            {activeVideo.kind === 'image' ? (
              <img
                src={activeVideo.src}
                alt={activeVideo.caption || activeVideo.creator}
                referrerPolicy="no-referrer"
                className="w-full max-h-[75dvh] object-contain bg-black"
              />
            ) : (
              <video
                src={activeVideo.src}
                controls
                autoPlay
                playsInline
                className="w-full max-h-[75dvh] object-contain bg-black"
              />
            )}

            <div className="p-3.5 bg-[#0e261f] text-white space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">
                    {admin ? activeVideo.creator : 'የተረጋገጠ አቅራቢ'}
                  </p>
                  {activeVideo.caption && (
                    <p className="text-xs text-white/80 line-clamp-2 break-words">
                      {admin ? activeVideo.caption : maskContactText(activeVideo.caption)}
                    </p>
                  )}
                  {admin && (
                    <p className="text-xs text-[#f0dca8] font-semibold mt-1 tabular-nums select-all">
                      ስልክ፦ {activeVideo.phone || 'አልተመዘገበም'}
                    </p>
                  )}
                </div>
              </div>
              {admin && (
                <div className="flex flex-wrap items-center gap-2">
                  {activeVideo.phone && (
                    <>
                      <a
                        href={telHref(activeVideo.phone)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#d4af67] text-[#0e261f] text-xs font-bold"
                      >
                        <Phone size={13} />
                        <span>ደውል</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => copyText(`modal-vid-${activeVideo.id}`, activeVideo.phone || '')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 border border-white/25 text-white text-xs font-bold"
                      >
                        {copiedKey === `modal-vid-${activeVideo.id}` ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedKey === `modal-vid-${activeVideo.id}` ? 'ተቀድቷል' : 'ቅዳ'}</span>
                      </button>
                    </>
                  )}
                  {activeVideo.uid && (!me || activeVideo.uid !== me.uid) && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetUid = activeVideo.uid!;
                        setActiveVideo(null);
                        if (me) onChat(targetUid);
                        else cloud.login();
                      }}
                      className={`${goldBtn} shrink-0 min-h-[34px] py-1.5`}
                    >
                      መልእክት
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {openedDeal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`የግብይት ዝርዝር ${openedDeal.dealCode || makeDealCode(openedDeal.id)}`}
          className="fixed inset-0 z-50 bg-[#0b231c]/70 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setOpenedDealId('')}
        >
          <div
            className="w-full max-w-lg max-h-[85dvh] rounded-3xl overflow-hidden bg-[#eef5f1] shadow-2xl border border-white/60 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#0d4f3d] text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">የግብይት ዝርዝር</p>
                <p className="text-[10px] text-[#f0dca8] font-mono tabular-nums">
                  {openedDeal.dealCode || makeDealCode(openedDeal.id)}
                </p>
              </div>
              <button
                type="button"
                aria-label="ዝጋ"
                onClick={() => setOpenedDealId('')}
                className="shrink-0 w-8 h-8 rounded-full bg-white/15 border border-white/25 text-white flex items-center justify-center hover:bg-white/25 transition"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-3 overflow-y-auto overscroll-y-contain">
              {dealCard(openedDeal)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
