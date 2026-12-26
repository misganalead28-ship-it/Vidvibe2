import { useEffect, useState, type InputHTMLAttributes } from 'react';
import * as cloud from '../cloud';
import type {
  ListingDoc,
  ListingType,
  NewListingInput,
  OrderDoc,
  OrderStatus,
} from '../types';

const RATE = 0.05;
const field = 'w-full rounded-xl bg-slate-800 border border-slate-700 p-3 text-base';
const gold = 'px-4 py-2 rounded-xl bg-amber-500 text-slate-900 font-bold';
const card = 'rounded-2xl bg-slate-800 p-3 space-y-1 text-sm';

const STATUS: Record<OrderStatus, string> = {
  new: 'አዲስ',
  accepted: 'ተቀባይነት አግኝቷል',
  delivered: 'ደርሷል',
  completed: 'ተጠናቋል',
  cancelled: 'ተሰርዟል',
};

const isPhone = (s: string) => /^\+?[\d\s-]{9,}$/.test(s);
const sum = (list: OrderDoc[]) => list.reduce((n, o) => n + (o.fee || 0), 0).toFixed(2);

type MarketTab = 'sell' | 'buy' | 'deals' | 'mine' | 'admin';

interface DealDraft {
  item: ListingDoc;
  qty: string | number;
  address: string;
  phone: string;
}

interface MarketProps {
  me: cloud.User | null;
  onChat: (uid: string) => void;
}

export default function Market({ me, onChat }: MarketProps) {
  const [tab, setTab] = useState<MarketTab>('sell');
  const [items, setItems] = useState<ListingDoc[]>([]);
  const [deals, setDeals] = useState<OrderDoc[]>([]);
  const [admin, setAdmin] = useState(false);
  const [form, setForm] = useState<NewListingInput | null>(null);
  const [deal, setDeal] = useState<DealDraft | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fail = (e: unknown) => {
    const err = e as { code?: string; message?: string };
    setError(`ስህተት፦ ${err?.code || err?.message || 'Unknown error'}`);
  };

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
    run(async () => {
      await cloud.placeOrder(deal.item, qty, deal.address.trim(), deal.phone.trim(), RATE);
      setDeal(null);
      setTab('deals');
    });
  };

  const matches = (i: ListingDoc) =>
    (i.title + ' ' + i.area).toLowerCase().includes(q.trim().toLowerCase());

  const shown =
    tab === 'mine'
      ? items.filter((i) => i.uid === me?.uid)
      : tab === 'admin'
      ? items.filter((i) => i.status !== 'approved')
      : items.filter((i) => i.status === 'approved' && i.type === tab && matches(i));

  const tabs: [MarketTab, string][] = [
    ['sell', 'ግዛ'],
    ['buy', 'ሽጥ'],
    ['deals', 'ግብይቶች'],
    ['mine', 'የኔ'],
    ...(admin ? ([['admin', 'አስተዳደር']] as [MarketTab, string][]) : []),
  ];

  const done = deals.filter((o) => o.status === 'completed');

  const dealCard = (o: OrderDoc) => {
    const selling = !!me && o.seller === me.uid;
    const party = !!me && (selling || o.buyer === me.uid);
    const move = (s: OrderStatus, label: string) => (
      <button onClick={() => run(() => cloud.updateOrder(o.id, { status: s }))} className={gold}>
        {label}
      </button>
    );
    return (
      <div key={o.id} className={card}>
        <p className="font-bold">
          {o.qty} × {o.title} · {o.total} ብር
        </p>
        <p>
          {o.sellerName} ➜ {o.buyerName} · <b className="text-amber-400">{STATUS[o.status]}</b>
        </p>
        <p className="break-words select-all">
          {o.address} · {o.phone}
        </p>
        <p className="text-xs text-slate-400">
          ኮሚሽን (ከሻጩ)፦ {o.fee} ብር {o.feePaid ? '✓ ተከፍሏል' : ''}
        </p>
        <div className="flex flex-wrap gap-2">
          {party && o.status === 'new' && me && o.createdBy !== me.uid && move('accepted', 'ተቀበል')}
          {selling && o.status === 'accepted' && move('delivered', 'አድርሻለሁ')}
          {party && !selling && o.status === 'delivered' && move('completed', 'ተረክቤያለሁ')}
          {(party || admin) && (o.status === 'new' || o.status === 'accepted') && (
            <button
              onClick={() => run(() => cloud.updateOrder(o.id, { status: 'cancelled' }))}
              className="underline"
            >
              ሰርዝ
            </button>
          )}
          {party && (
            <button
              onClick={() => onChat(selling ? o.buyer : o.seller)}
              className="underline"
            >
              መልእክት
            </button>
          )}
          {admin && o.status === 'completed' && !o.feePaid && (
            <button
              onClick={() => run(() => cloud.updateOrder(o.id, { feePaid: true }))}
              className={gold}
            >
              ኮሚሽን ተከፍሏል
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="p-3 space-y-3">
      <div className="flex justify-between items-center gap-2">
        <h2 className="text-lg font-extrabold leading-snug min-w-0">አለታ ወንዶ ኦንላይን ሃይፐር ማርኬት</h2>
        <button
          onClick={() => {
            if (!me) {
              cloud.login();
              return;
            }
            setForm(
              form ? null : { type: 'sell', title: '', price: '', area: '', desc: '', file: null }
            );
            setError('');
          }}
          className={gold + ' whitespace-nowrap'}
        >
          {form ? 'ዝጋ' : '+ ለጥፍ'}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-amber-400">
          {error}
        </p>
      )}

      {form ? (
        <div className="space-y-2">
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
          <p className="text-xs text-slate-400">
            አስተዳዳሪው ሲያጸድቅ ይታያል። ግብይት ሲጠናቀቅ ሻጩ 5% ኮሚሽን ይከፍላል።
          </p>
          <button onClick={post} disabled={busy} className={gold + ' w-full'}>
            {busy ? 'በመለጠፍ ላይ...' : 'ለጥፍ'}
          </button>
        </div>
      ) : (
        <>
          <div className="flex gap-1">
            {tabs.map(([k, label]) => (
              <button
                key={k}
                onClick={() => {
                  setTab(k);
                  setDeal(null);
                }}
                className={`flex-1 py-2 rounded-xl text-xs font-bold ${
                  tab === k
                    ? k === 'buy'
                      ? 'bg-red-600 text-white'
                      : 'bg-emerald-800 text-white'
                    : 'bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === 'deals' ? (
            <>
              {deals.filter((o) => !!me && o.members.includes(me.uid)).map(dealCard)}
              {!deals.some((o) => !!me && o.members.includes(me.uid)) && (
                <p className="text-center text-slate-400 py-6">እስካሁን ግብይት የለም።</p>
              )}
            </>
          ) : (
            <>
              {tab === 'admin' && (
                <div className={card}>
                  <p>
                    የተጠናቀቁ፦ {done.length} · ያልተከፈለ ኮሚሽን፦{' '}
                    <b>{sum(done.filter((o) => !o.feePaid))} ብር</b> · የተሰበሰበ፦{' '}
                    <b>{sum(done.filter((o) => o.feePaid))} ብር</b>
                  </p>
                </div>
              )}
              {(tab === 'sell' || tab === 'buy') && (
                <input
                  aria-label="ፈልግ"
                  placeholder="በዕቃ ስም ወይም በሰፈር ይፈልጉ"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className={field}
                />
              )}
              {shown.map((i) => (
                <div key={i.id} className={card}>
                  <div className="flex gap-3">
                    {i.photo && (
                      <img
                        src={i.photo}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-slate-400">
                        {i.sellerName} · {i.area}
                      </p>
                      <p className="font-bold break-words">{i.title}</p>
                      <p className="text-xl font-extrabold">
                        {i.price} <span className="text-xs">ብር</span>
                      </p>
                    </div>
                    {(tab === 'sell' || tab === 'buy') && i.uid !== me?.uid && (
                      <button
                        onClick={() =>
                          me
                            ? setDeal({ item: i, qty: 1, address: '', phone: '' })
                            : cloud.login()
                        }
                        className={`self-center px-5 py-2 rounded-lg font-bold text-white ${
                          tab === 'sell' ? 'bg-emerald-800' : 'bg-red-600'
                        }`}
                      >
                        {tab === 'sell' ? 'ግዛ' : 'ሽጥ'}
                      </button>
                    )}
                  </div>
                  {i.desc && <p className="break-words">{i.desc}</p>}
                  {tab === 'mine' && (
                    <p className="text-amber-400">
                      {i.status === 'approved' ? 'ጸድቋል' : 'ማጽደቅ በመጠባበቅ ላይ'}
                    </p>
                  )}
                  <div className="flex gap-3">
                    {tab === 'admin' && (
                      <button
                        onClick={() => run(() => cloud.approveListing(i.id))}
                        className={gold}
                      >
                        አጽድቅ
                      </button>
                    )}
                    {(i.uid === me?.uid || admin) && (
                      <button
                        onClick={() => run(() => cloud.removeListing(i.id))}
                        className="underline"
                      >
                        አጥፋ
                      </button>
                    )}
                  </div>
                  {deal?.item.id === i.id && (
                    <div className="space-y-2 pt-2">
                      {renderInput(deal, setDeal, 'qty', 'ብዛት', {
                        type: 'number',
                        min: 1,
                        max: 100,
                      })}
                      {renderInput(deal, setDeal, 'address', 'አድራሻ', { maxLength: 120 })}
                      {renderInput(deal, setDeal, 'phone', 'የእርስዎ ስልክ ቁጥር', {
                        inputMode: 'tel',
                        maxLength: 15,
                      })}
                      <p>
                        ጠቅላላ፦ <b>{i.price * (+deal.qty || 0)} ብር</b>
                      </p>
                      <button onClick={confirm} disabled={busy} className={gold + ' w-full'}>
                        አረጋግጥ
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {!shown.length && <p className="text-center text-slate-400 py-6">ምንም የለም።</p>}
              {tab === 'admin' && deals.map(dealCard)}
            </>
          )}
        </>
      )}
    </div>
  );
}
