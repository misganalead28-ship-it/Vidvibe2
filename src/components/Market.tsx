import { useEffect, useState, type InputHTMLAttributes } from 'react';
import { Plus, Search, Store, X } from 'lucide-react';
import * as cloud from '../cloud';
import type {
  ListingDoc,
  ListingType,
  NewListingInput,
  OrderDoc,
  OrderStatus,
} from '../types';
import birrPatternBg from '../assets/images/birr_pattern_bg_1798285858553.jpg';
import shopHeaderImg from '../assets/images/aleta_shop_header_1798285859152.jpg';
import coffeeImg from '../assets/images/cat_coffee_sidama_1798275124534.jpg';
import produceImg from '../assets/images/cat_fresh_produce_1798275126936.jpg';
import groceryImg from '../assets/images/cat_groceries_staples_1798275127362.jpg';
import electronicsImg from '../assets/images/cat_electronics_home_1798275127656.jpg';
import fashionImg from '../assets/images/cat_fashion_textiles_1798275126741.jpg';

const RATE = 0.05;
const SAMPLE_UID_PREFIX = 'sample-';
const SAMPLE_DEALS_KEY = 'vidvibe-aw-sample-deals';

const field = 'aw-input w-full rounded-xl p-3 text-base';
const goldBtn = 'aw-btn-gold px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap';
const glassCard = 'aw-glass rounded-2xl p-4 space-y-2.5 text-sm';

const STATUS: Record<OrderStatus, string> = {
  new: 'አዲስ',
  accepted: 'ተቀባይነት አግኝቷል',
  delivered: 'ደርሷል',
  completed: 'ተጠናቋል',
  cancelled: 'ተሰርዟል',
};

const isPhone = (s: string) => /^\+?[\d\s-]{9,}$/.test(s);
const sum = (list: OrderDoc[]) => list.reduce((n, o) => n + (o.fee || 0), 0).toFixed(2);
const formatBirr = (n: number) => n.toLocaleString('en-US');

const SAMPLE_LISTINGS: (ListingDoc & { sample: true })[] = [
  {
    id: 'sample-sell-coffee',
    uid: `${SAMPLE_UID_PREFIX}seller-1`,
    sellerName: 'ታምራት ቦጋለ',
    type: 'sell',
    title: 'የሲዳማ ቡና (1ኛ ደረጃ እጥብ)',
    price: 480,
    area: 'ቦኩሌ ቀበሌ',
    desc: 'ከራሳችን ማሳ የተሰበሰበ ትኩስ ንጹህ የሲዳማ ቡና፣ በኪሎ ይሸጣል።',
    photo: coffeeImg,
    status: 'approved',
    created: 1700000005000,
    sample: true,
  },
  {
    id: 'sample-sell-produce',
    uid: `${SAMPLE_UID_PREFIX}seller-2`,
    sellerName: 'ትዕግስት ዳንኤል',
    type: 'sell',
    title: 'ትኩስ የአቮካዶና ሙዝ ቅርጫት',
    price: 350,
    area: 'ዳላ ቀበሌ',
    desc: 'በየዕለቱ የሚቆረጥ ትኩስ የአቮካዶና የፍራፍሬ ቅርጫት ለቤትና ለካፌ።',
    photo: produceImg,
    status: 'approved',
    created: 1700000004000,
    sample: true,
  },
  {
    id: 'sample-sell-fashion',
    uid: `${SAMPLE_UID_PREFIX}seller-3`,
    sellerName: 'ሀብታሙ አሰፋ',
    type: 'sell',
    title: 'ባህላዊ የሀገር ልብስ (የተሸመነ)',
    price: 2400,
    area: 'መሀል ከተማ',
    desc: 'ጥራት ያለው የጥጥ ጥልፍና ጋቢ በተመጣጣኝ ዋጋ ይገኛል።',
    photo: fashionImg,
    status: 'approved',
    created: 1700000003000,
    sample: true,
  },
  {
    id: 'sample-buy-teff',
    uid: `${SAMPLE_UID_PREFIX}buyer-1`,
    sellerName: 'ብርሃኔ ገብሬ',
    type: 'buy',
    title: '25 ኪሎ ነጭ ጤፍ እፈልጋለሁ',
    price: 4200,
    area: 'አራዳ ሰፈር',
    desc: 'ንጹህ ነጭ ጤፍ ወይም ጥሩ ዱቄት በፍጥነት የሚያቀርብ ሻጭ እፈልጋለሁ።',
    photo: groceryImg,
    status: 'approved',
    created: 1700000002000,
    sample: true,
  },
  {
    id: 'sample-buy-blender',
    uid: `${SAMPLE_UID_PREFIX}buyer-2`,
    sellerName: 'ሳሙኤል ታደሰ',
    type: 'buy',
    title: 'ብሌንደር ወይም የወጥ ቤት እቃ',
    price: 3800,
    area: 'ሆስፒታል ሰፈር',
    desc: 'አዲስ ወይም በጥሩ ሁኔታ ያለ ብሌንደር / የኤሌክትሪክ ምድጃ እገዛለሁ።',
    photo: electronicsImg,
    status: 'approved',
    created: 1700000001000,
    sample: true,
  },
];

type MarketTab = 'sell' | 'buy' | 'deals' | 'mine' | 'admin';

type DisplayListing = ListingDoc & { sample?: boolean };
type DisplayOrder = OrderDoc & { sample?: boolean };

interface DealDraft {
  item: DisplayListing;
  qty: string | number;
  address: string;
  phone: string;
}

interface MarketProps {
  me: cloud.User | null;
  onChat: (uid: string) => void;
}

function loadSampleDeals(): DisplayOrder[] {
  try {
    const raw = localStorage.getItem(SAMPLE_DEALS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function Market({ me, onChat }: MarketProps) {
  const [tab, setTab] = useState<MarketTab>('sell');
  const [items, setItems] = useState<ListingDoc[]>([]);
  const [deals, setDeals] = useState<OrderDoc[]>([]);
  const [sampleDeals, setSampleDeals] = useState<DisplayOrder[]>(loadSampleDeals);
  const [admin, setAdmin] = useState(false);
  const [form, setForm] = useState<NewListingInput | null>(null);
  const [deal, setDeal] = useState<DealDraft | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const myUid = me?.uid || 'guest-preview';

  const fail = (e: unknown) => {
    const err = e as { code?: string; message?: string };
    setError(`ስህተት፦ ${err?.code || err?.message || 'Unknown error'}`);
  };

  useEffect(() => {
    try {
      localStorage.setItem(SAMPLE_DEALS_KEY, JSON.stringify(sampleDeals));
    } catch {
      // ignore storage errors
    }
  }, [sampleDeals]);

  useEffect(() => {
    setAdmin(false);
    if (!me) return;
    let active = true;
    cloud.isAdmin(me.uid).then(
      (ok) => {
        if (active) setAdmin(ok);
      },
      () => {}
    );
    return () => {
      active = false;
    };
  }, [me]);

  useEffect(() => cloud.watchListings(me?.uid, admin, setItems, fail), [me, admin]);

  useEffect(() => {
    setDeals([]);
    if (!me) return;
    return cloud.watchOrders(me.uid, admin, setDeals, fail);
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
    if (
      !form.title.trim() ||
      !(Number.isInteger(+form.price) && +form.price > 0) ||
      !form.area.trim()
    ) {
      setError('ስም፣ ዋጋ (ሙሉ ቁጥር) እና ሰፈር ያስገቡ።');
      return;
    }
    run(async () => {
      await cloud.addListing(form);
      setForm(null);
      setTab('mine');
      setNotice('ልጥፍዎ ተልኳል። አስተዳዳሪው ሲያጸድቀው ይታያል።');
    });
  };

  const confirm = () => {
    if (!deal) return;
    const qty = +deal.qty;
    if (
      !(Number.isInteger(qty) && qty > 0 && qty <= 100) ||
      !deal.address.trim() ||
      !isPhone(deal.phone.trim())
    ) {
      setError('ብዛት፣ አድራሻ እና ስልክ ቁጥር ያስገቡ።');
      return;
    }

    if (deal.item.sample) {
      const meName = me?.displayName || 'እንግዳ ተጠቃሚ';
      const isBuyReq = deal.item.type === 'buy';
      const buyer = isBuyReq ? deal.item.uid : myUid;
      const seller = isBuyReq ? myUid : deal.item.uid;
      const total = deal.item.price * qty;
      const previewOrder: DisplayOrder = {
        id: `sample-order-${Date.now()}`,
        listingId: deal.item.id,
        title: deal.item.title,
        qty,
        total,
        fee: Math.round(total * RATE * 100) / 100,
        feePaid: false,
        address: deal.address.trim(),
        phone: deal.phone.trim(),
        buyer,
        seller,
        buyerName: isBuyReq ? deal.item.sellerName : meName,
        sellerName: isBuyReq ? meName : deal.item.sellerName,
        members: [buyer, seller],
        createdBy: myUid,
        status: 'new',
        created: Date.now(),
        sample: true,
      };
      setSampleDeals((prev) => [previewOrder, ...prev]);
      setDeal(null);
      setError('');
      setNotice('የምሳሌ ትዕዛዝዎ በ «ግብይቶች» ውስጥ ተመዝግቧል።');
      setTab('deals');
      return;
    }

    run(async () => {
      await cloud.placeOrder(deal.item, qty, deal.address.trim(), deal.phone.trim(), RATE);
      setDeal(null);
      setTab('deals');
      setNotice('ትዕዛዝዎ ተልኳል።');
    });
  };

  const updateAnyOrder = (o: DisplayOrder, patch: Partial<Pick<OrderDoc, 'status' | 'feePaid'>>) => {
    if (o.sample) {
      setSampleDeals((prev) =>
        prev.map((x) => (x.id === o.id ? { ...x, ...patch } : x))
      );
      return;
    }
    run(() => cloud.updateOrder(o.id, patch));
  };

  const removeSampleDeal = (id: string) => {
    setSampleDeals((prev) => prev.filter((x) => x.id !== id));
  };

  const matches = (i: DisplayListing) =>
    (i.title + ' ' + i.area + ' ' + i.sellerName).toLowerCase().includes(q.trim().toLowerCase());

  const combinedApproved: DisplayListing[] = [
    ...items.filter((i) => i.status === 'approved'),
    ...SAMPLE_LISTINGS,
  ];

  const sellerCount = combinedApproved.filter((i) => i.type === 'sell').length;
  const buyerCount = combinedApproved.filter((i) => i.type === 'buy').length;

  const shown: DisplayListing[] =
    tab === 'mine'
      ? items.filter((i) => i.uid === me?.uid)
      : tab === 'admin'
      ? items.filter((i) => i.status !== 'approved')
      : combinedApproved.filter((i) => i.type === tab && matches(i));

  const tabs: [MarketTab, string][] = [
    ['sell', 'ግዛ'],
    ['buy', 'ሽጥ'],
    ['deals', 'ግብይቶች'],
    ['mine', 'የኔ'],
    ...(admin ? ([['admin', 'አስተዳደር']] as [MarketTab, string][]) : []),
  ];

  const allDeals: DisplayOrder[] = [...deals, ...sampleDeals].sort((a, b) => b.created - a.created);
  const myDeals = allDeals.filter((o) =>
    o.sample ? o.createdBy === myUid || o.members.includes(myUid) : !!me && o.members.includes(me.uid)
  );
  const done = deals.filter((o) => o.status === 'completed');

  const dealCard = (o: DisplayOrder) => {
    const viewerUid = o.sample ? myUid : me?.uid || '';
    const selling = !!viewerUid && o.seller === viewerUid;
    const party = !!viewerUid && (selling || o.buyer === viewerUid);
    const move = (s: OrderStatus, label: string) => (
      <button onClick={() => updateAnyOrder(o, { status: s })} className={goldBtn}>
        {label}
      </button>
    );
    return (
      <article key={o.id} className={glassCard}>
        <div className="flex items-start justify-between gap-2">
          <p className="font-bold text-[#102a22] leading-snug">
            <span className="tabular-nums">{o.qty}</span> × {o.title}
          </p>
          <p className="font-extrabold text-[#0d4f3d] tabular-nums whitespace-nowrap">
            {formatBirr(o.total)} <span className="text-xs font-semibold">ብር</span>
          </p>
        </div>

        <p className="text-xs text-[#2d4e43]">
          {o.sellerName} ➜ {o.buyerName} · <b className="text-[#8a6420]">{STATUS[o.status]}</b>
          {o.sample && <span className="text-[#4c6b60]"> · ምሳሌ</span>}
        </p>

        <p className="text-xs text-[#315046] break-words select-all">
          {o.address} · <span className="tabular-nums">{o.phone}</span>
        </p>

        <div className="pt-2 border-t aw-divider flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs text-[#456359] tabular-nums">
            ኮሚሽን (5% ከሻጩ)፦ {o.fee} ብር {o.feePaid ? '· ✓ ተከፍሏል' : ''}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {party && o.status === 'new' && (o.sample || (me && o.createdBy !== me.uid)) &&
              move('accepted', 'ተቀበል')}
            {selling && o.status === 'accepted' && move('delivered', 'አድርሻለሁ')}
            {party && !selling && o.status === 'delivered' && move('completed', 'ተረክቤያለሁ')}
            {(party || admin) && (o.status === 'new' || o.status === 'accepted') && (
              <button
                onClick={() => updateAnyOrder(o, { status: 'cancelled' })}
                className="text-xs font-semibold text-[#983228] underline underline-offset-2 px-1 py-1"
              >
                ሰርዝ
              </button>
            )}
            {party && (
              <button
                onClick={() => {
                  if (o.sample) {
                    setNotice('ይህ የምሳሌ ግብይት ነው። በእውነተኛ ልጥፍ ላይ ቀጥታ መልእክት መላክ ይችላሉ።');
                    return;
                  }
                  onChat(selling ? o.buyer : o.seller);
                }}
                className="text-xs font-semibold text-[#0d4f3d] underline underline-offset-2 px-1 py-1"
              >
                መልእክት
              </button>
            )}
            {o.sample && (
              <button
                onClick={() => removeSampleDeal(o.id)}
                className="text-xs text-[#4c6b60] underline underline-offset-2 px-1 py-1"
              >
                አጽዳ
              </button>
            )}
            {admin && !o.sample && o.status === 'completed' && !o.feePaid && (
              <button
                onClick={() => updateAnyOrder(o, { feePaid: true })}
                className={goldBtn}
              >
                ኮሚሽን ተከፍሏል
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
      <div className="relative z-10 h-full overflow-y-auto no-scrollbar pt-14 pb-6 px-3.5 space-y-4">
        {/* Hero Interior Header */}
        <div role="banner" className="aw-hero relative rounded-3xl overflow-hidden min-h-[152px] flex flex-col justify-between p-4 text-white">
          <img
            src={shopHeaderImg}
            alt="አለታ ወንዶ ኦንላይን ሃይፐር ማርኬት"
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
              <p className="text-xs font-medium text-[#f0dca8] tracking-wide">
                አለታ ወንዶ · ሲዳማ ገበያ
              </p>
              <h2
                className="text-xl font-extrabold leading-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                አለታ ወንዶ ኦንላይን ሃይፐር ማርኬት
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!me) {
                  cloud.login();
                  return;
                }
                setForm(
                  form
                    ? null
                    : { type: 'sell', title: '', price: '', area: '', desc: '', file: null }
                );
                setError('');
                setNotice('');
              }}
              className={`${goldBtn} shrink-0 min-h-[40px] flex items-center gap-1.5`}
            >
              {form ? <X size={16} /> : <Plus size={16} />}
              <span>{form ? 'ዝጋ' : 'ለጥፍ'}</span>
            </button>
          </div>

          <div className="relative pt-4 flex items-center justify-between gap-2 text-xs text-[#e6f3ed]">
            <p className="tabular-nums">
              {sellerCount} ሻጮች · {buyerCount} ገዢዎች · 5% ኮሚሽን
            </p>
          </div>
        </div>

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
            <select
              aria-label="ዓይነት"
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as ListingType })}
              className={field}
            >
              <option value="sell">ሻጭ፦ የምሸጠው አለኝ</option>
              <option value="buy">ገዢ፦ መግዛት የምፈልገው አለ</option>
            </select>
            {renderInput(form, setForm, 'title', 'የዕቃው ስም', { maxLength: 60 })}
            {renderInput(form, setForm, 'price', 'ዋጋ ለአንዱ (ብር)', {
              type: 'number',
              min: 1,
              step: 1,
            })}
            {renderInput(form, setForm, 'area', 'ሰፈር / ቀበሌ', { maxLength: 60 })}
            {renderInput(form, setForm, 'desc', 'መግለጫ', { maxLength: 200 })}
            <input
              type="file"
              accept="image/*"
              aria-label="ፎቶ"
              onChange={(e) => setForm({ ...form, file: e.target.files?.[0] || null })}
              className={field}
            />
            <p className="text-xs text-[#3b594f] leading-relaxed">
              አስተዳዳሪው ሲያጸድቅ ይታያል። ግብይት ሲጠናቀቅ ሻጩ 5% ኮሚሽን ይከፍላል።
            </p>
            <button
              type="button"
              onClick={post}
              disabled={busy}
              className={`${goldBtn} w-full min-h-[44px] disabled:opacity-60`}
            >
              {busy ? 'በመለጠፍ ላይ...' : 'ለጥፍ'}
            </button>
          </div>
        ) : (
          <>
            {/* Frosted Glass Segmented Navigation Tabs */}
            <div className="aw-glass-subtle rounded-2xl p-1 flex gap-1">
              {tabs.map(([k, label]) => {
                const active = tab === k;
                const activeCls =
                  k === 'buy' ? 'aw-btn-buy' : 'aw-btn-sell';
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setTab(k);
                      setDeal(null);
                      setError('');
                    }}
                    className={`flex-1 min-h-[40px] py-2 px-1 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                      active
                        ? activeCls
                        : 'text-[#1b3d33] hover:bg-white/40'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {tab === 'deals' ? (
              <div className="space-y-3">
                {myDeals.map(dealCard)}
                {!myDeals.length && (
                  <div className="aw-glass rounded-2xl p-8 text-center space-y-2">
                    <p className="font-bold text-[#102a22]">እስካሁን ግብይት የለም።</p>
                    <p className="text-xs text-[#3c5a50]">
                      ከ «ግዛ» ወይም «ሽጥ» ትዕዛዝ ሲያደርጉ እዚህ ይታያል።
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {tab === 'admin' && (
                  <div className={glassCard}>
                    <p className="font-bold text-[#102a22]">የኮሚሽን ማጠቃለያ</p>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                      <div className="pt-1">
                        <p className="text-lg font-extrabold text-[#102a22] tabular-nums">
                          {done.length}
                        </p>
                        <p className="text-xs text-[#456359]">የተጠናቀቁ</p>
                      </div>
                      <div className="pt-1">
                        <p className="text-base font-extrabold text-[#983228] tabular-nums">
                          {sum(done.filter((o) => !o.feePaid))}
                        </p>
                        <p className="text-xs text-[#456359]">ያልተከፈለ ብር</p>
                      </div>
                      <div className="pt-1">
                        <p className="text-base font-extrabold text-[#0d4f3d] tabular-nums">
                          {sum(done.filter((o) => o.feePaid))}
                        </p>
                        <p className="text-xs text-[#456359]">የተሰበሰበ ብር</p>
                      </div>
                    </div>
                  </div>
                )}

                {(tab === 'sell' || tab === 'buy') && (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search
                        size={17}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#3a594f] pointer-events-none"
                      />
                      <input
                        aria-label="ፈልግ"
                        placeholder="በዕቃ ስም፣ በሰፈር ወይም በስም ይፈልጉ"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        className="aw-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm min-h-[44px]"
                      />
                    </div>
                    <p className="text-xs font-medium text-[#1b3d33] px-1">
                      {tab === 'sell'
                        ? 'የሻጮች ዕቃዎች · ለመግዛት «ግዛ» የሚለውን ይጫኑ'
                        : 'የገዢዎች ጥያቄዎች · ለመሸጥ «ሽጥ» የሚለውን ይጫኑ'}
                    </p>
                  </div>
                )}

                {shown.map((i) => (
                  <article key={i.id} className={glassCard}>
                    <div className="flex gap-3 items-start">
                      {i.photo ? (
                        <img
                          src={i.photo}
                          alt={i.title}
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
                          {i.sellerName} · {i.area}
                          {i.sample ? ' · ምሳሌ' : ''}
                        </p>
                        <h3 className="font-bold text-[#102a22] text-sm leading-snug break-words">
                          {i.title}
                        </h3>
                        <p className="text-xl font-extrabold text-[#0d4f3d] tabular-nums">
                          {formatBirr(i.price)}{' '}
                          <span className="text-xs font-semibold text-[#315046]">ብር</span>
                        </p>
                      </div>

                      {(tab === 'sell' || tab === 'buy') && i.uid !== me?.uid && (
                        <button
                          type="button"
                          onClick={() => {
                            if (i.sample || me) {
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
                          {tab === 'sell' ? 'ግዛ' : 'ሽጥ'}
                        </button>
                      )}
                    </div>

                    {i.desc && (
                      <p className="text-xs text-[#28463c] leading-relaxed break-words">
                        {i.desc}
                      </p>
                    )}

                    {tab === 'mine' && (
                      <p className="text-xs font-semibold text-[#8a6420]">
                        {i.status === 'approved' ? 'ጸድቋል' : 'ማጽደቅ በመጠባበቅ ላይ'}
                      </p>
                    )}

                    {!i.sample && (tab === 'admin' || i.uid === me?.uid || admin) && (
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
                            {i.type === 'sell' ? 'የግዢ ትዕዛዝ' : 'የመሸጥ ጥያቄ'}
                            {i.sample ? ' · የምሳሌ ሙከራ' : ''}
                          </p>
                          <button
                            type="button"
                            onClick={() => setDeal(null)}
                            className="text-xs text-[#3b5b50] underline underline-offset-2"
                          >
                            ዝጋ
                          </button>
                        </div>
                        {renderInput(deal, setDeal, 'qty', 'ብዛት', {
                          type: 'number',
                          min: 1,
                          max: 100,
                        })}
                        {renderInput(deal, setDeal, 'address', 'አድራሻ (ሰፈር / ምልክት)', {
                          maxLength: 120,
                        })}
                        {renderInput(deal, setDeal, 'phone', 'የእርስዎ ስልክ ቁጥር', {
                          inputMode: 'tel',
                          maxLength: 15,
                        })}
                        <div className="flex items-center justify-between text-xs text-[#28463c] tabular-nums">
                          <span>
                            ጠቅላላ፦{' '}
                            <b className="text-sm text-[#0d4f3d]">
                              {formatBirr(i.price * (+deal.qty || 0))} ብር
                            </b>
                          </span>
                          <span>
                            ኮሚሽን (5%)፦{' '}
                            {(Math.round(i.price * (+deal.qty || 0) * RATE * 100) / 100).toFixed(2)}{' '}
                            ብር
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={confirm}
                          disabled={busy}
                          className={`${goldBtn} w-full min-h-[44px] disabled:opacity-60`}
                        >
                          አረጋግጥ
                        </button>
                      </div>
                    )}
                  </article>
                ))}

                {!shown.length && (
                  <div className="aw-glass rounded-2xl p-8 text-center">
                    <p className="text-sm font-medium text-[#3b5b50]">ምንም የለም።</p>
                  </div>
                )}

                {tab === 'admin' && deals.map(dealCard)}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
