import { useState } from 'react';
import {
  Check,
  Copy,
  Package,
  Phone,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import * as cloud from '../cloud';
import type {
  HypermarketItem,
  HypermarketOrder,
  HypermarketOrderStatus,
} from '../types';

const RULES_SNIPPET = `match /hypermarketItems/{itemId} {
  allow read: if true;
  allow create: if request.auth != null;
  allow update, delete: if request.auth != null && (
    resource.data.sellerUid == request.auth.uid ||
    request.auth.token.email == '${cloud.OWNER_EMAIL}'
  );
}
match /hypermarketOrders/{orderId} {
  allow create: if request.auth != null;
  allow read: if request.auth != null && (
    resource.data.buyerUid == request.auth.uid ||
    request.auth.token.email == '${cloud.OWNER_EMAIL}'
  );
  allow update: if request.auth != null &&
    request.auth.token.email == '${cloud.OWNER_EMAIL}';
}`;

const ORDER_STATUS_LABEL: Record<HypermarketOrderStatus, string> = {
  pending_broker: 'Awaiting Confirmation',
  confirmed: 'Confirmed',
  picked_up: 'Picked Up',
  delivered: 'Delivered',
  settled: 'Settled',
  cancelled: 'Cancelled',
};

const NEXT_STATUS: Partial<Record<HypermarketOrderStatus, { status: HypermarketOrderStatus; label: string }>> = {
  pending_broker: { status: 'confirmed', label: 'Confirm Order' },
  confirmed: { status: 'picked_up', label: 'Mark Picked Up' },
  picked_up: { status: 'delivered', label: 'Mark Delivered' },
  delivered: { status: 'settled', label: 'Settle Payout' },
};

const fmtEtb = (n: number) => `${Math.round(n).toLocaleString('en-US')} ETB`;

interface HypermarketAdminProps {
  items: HypermarketItem[];
  orders: HypermarketOrder[];
  rulesBlocked: boolean;
  toast: (msg: string) => void;
}

export function HypermarketAdmin({
  items,
  orders,
  rulesBlocked,
  toast,
}: HypermarketAdminProps) {
  const [section, setSection] = useState<'orders' | 'listings' | 'rules'>('orders');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [feeDrafts, setFeeDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingItems = items.filter((i) => i.status === 'pending');
  const liveItems = items.filter((i) => i.status === 'approved');
  const openOrders = orders.filter(
    (o) => o.status !== 'settled' && o.status !== 'cancelled'
  );
  const totalCommission = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + (o.brokerFeeEtb || 0), 0);

  const handleStatus = async (order: HypermarketOrder, next: HypermarketOrderStatus) => {
    setBusyId(order.id);
    const res = await cloud.updateHypermarketOrder(order.id, {
      status: next,
      brokerNote: noteDrafts[order.id] ?? order.brokerNote ?? '',
    });
    setBusyId(null);
    if (res.ok) toast(`Order ${order.orderCode} → ${ORDER_STATUS_LABEL[next]}`);
    else toast(res.error || 'Could not update order');
  };

  const handleSaveNote = async (order: HypermarketOrder) => {
    const brokerNote = (noteDrafts[order.id] ?? order.brokerNote ?? '').trim();
    setBusyId(order.id);
    const res = await cloud.updateHypermarketOrder(order.id, { brokerNote });
    setBusyId(null);
    if (res.ok) toast('Note saved');
    else toast(res.error || 'Could not save note');
  };

  const handleItemAction = async (
    item: HypermarketItem,
    patch: Partial<Omit<HypermarketItem, 'id'>>,
    okMsg: string
  ) => {
    setBusyId(item.id);
    const res = await cloud.updateHypermarketItem(item.id, patch);
    setBusyId(null);
    if (res.ok) toast(okMsg);
    else toast(res.error || 'Update failed');
  };

  const handleDelete = async (item: HypermarketItem) => {
    setBusyId(item.id);
    const res = await cloud.deleteHypermarketItem(item.id);
    setBusyId(null);
    if (res.ok) toast(`Removed ${item.code}`);
    else toast(res.error || 'Delete failed');
  };

  const copyRules = () => {
    navigator.clipboard?.writeText(RULES_SNIPPET);
    toast('Firestore rules copied');
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="rounded-2xl bg-[#17201b] text-[#faf8f5] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck size={18} className="text-[#e6cc8f] shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">VidVibe Management Desk</p>
              <p className="text-[11px] text-[#faf8f5]/70 truncate">
                Private broker view · Contacts hidden from buyers &amp; sellers
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSection('rules')}
            className="text-[11px] font-semibold text-[#e6cc8f] whitespace-nowrap shrink-0 underline underline-offset-4"
          >
            Rules
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2 pt-2 border-t border-white/10">
          <div>
            <p className="text-lg font-bold tabular-nums leading-tight">{openOrders.length}</p>
            <p className="text-[10px] text-[#faf8f5]/65">Open</p>
          </div>
          <div>
            <p className="text-lg font-bold tabular-nums leading-tight">{pendingItems.length}</p>
            <p className="text-[10px] text-[#faf8f5]/65">Pending</p>
          </div>
          <div>
            <p className="text-lg font-bold tabular-nums leading-tight">{liveItems.length}</p>
            <p className="text-[10px] text-[#faf8f5]/65">Live</p>
          </div>
          <div>
            <p className="text-lg font-bold tabular-nums leading-tight text-[#e6cc8f]">
              {Math.round(totalCommission).toLocaleString('en-US')}
            </p>
            <p className="text-[10px] text-[#faf8f5]/65">Fee ETB</p>
          </div>
        </div>
      </div>

      {rulesBlocked && (
        <div className="rounded-2xl border border-amber-500/50 bg-[#fff8ea] p-3.5 text-[#1d1b22] space-y-2">
          <p className="text-xs font-bold">Firestore rules required for Hypermarket</p>
          <p className="text-xs text-[#595360] leading-relaxed">
            Add the rules for <b>hypermarketItems</b> and <b>hypermarketOrders</b> in your Firebase
            Console so orders and listings sync live.
          </p>
          <button
            type="button"
            onClick={copyRules}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17201b] text-white text-xs font-semibold"
          >
            <Copy size={13} /> Copy Rules
          </button>
        </div>
      )}

      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#efebe4]">
        {(
          [
            ['orders', `Orders (${orders.length})`],
            ['listings', `Listings (${items.length})`],
            ['rules', 'Rules'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSection(k)}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
              section === k
                ? 'bg-white text-[#17201b] shadow-sm'
                : 'text-[#66616f] hover:text-[#17201b]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === 'orders' && (
        <div className="space-y-3">
          {!orders.length && (
            <div className="rounded-2xl border border-[#e4ded2] bg-white p-6 text-center text-sm text-[#66616f]">
              No broker orders yet. Orders placed in Aleta Wondo Online Hypermarket will appear here
              with both buyer and seller contacts.
            </div>
          )}
          {orders.map((order) => {
            const nextStep = NEXT_STATUS[order.status];
            const firstItem = order.items[0];
            const isBusy = busyId === order.id;
            return (
              <article
                key={order.id}
                className="rounded-2xl border border-[#e4ded2] bg-white p-4 space-y-3 text-[#1d1b22]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold tabular-nums">{order.orderCode}</p>
                    <p className="text-xs text-[#66616f]">
                      {ORDER_STATUS_LABEL[order.status]} ·{' '}
                      {order.paymentMethod === 'cash_on_delivery'
                        ? 'Cash on Delivery'
                        : order.paymentMethod === 'telebirr_management'
                        ? 'Telebirr via Mgmt'
                        : 'CBE via Mgmt'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold tabular-nums">
                      {firstItem?.isQuote && order.totalEtb === 0
                        ? 'Quote'
                        : fmtEtb(order.totalEtb)}
                    </p>
                    {order.brokerFeeEtb > 0 && (
                      <p className="text-[11px] font-semibold text-[#1b4332] tabular-nums">
                        Fee: {fmtEtb(order.brokerFeeEtb)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-2 py-2 border-y border-[#efeae0]">
                  {order.items.map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{it.title}</p>
                        <p className="text-[#66616f] tabular-nums">
                          {it.code} · {it.qty} × {it.unit}
                          {it.priceEtb > 0 ? ` · ${fmtEtb(it.priceEtb)}` : ' · Confirm price'}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums shrink-0">
                        {it.priceEtb > 0 ? fmtEtb(it.priceEtb * it.qty) : '—'}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-2 text-xs">
                  <div className="rounded-xl bg-[#faf8f5] p-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#17201b]">Buyer · {order.buyerName}</p>
                      <p className="text-[#66616f] break-words">{order.deliveryArea}</p>
                      {order.deliveryNote && (
                        <p className="text-[#66616f] mt-0.5 italic">Note: {order.deliveryNote}</p>
                      )}
                    </div>
                    {order.buyerPhone && (
                      <a
                        href={`tel:${order.buyerPhone}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1b4332] text-white font-semibold whitespace-nowrap shrink-0"
                      >
                        <Phone size={12} /> {order.buyerPhone}
                      </a>
                    )}
                  </div>

                  {order.items.map((it, idx) => (
                    <div
                      key={`s-${idx}`}
                      className="rounded-xl bg-[#f4f1ea] p-2.5 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#17201b]">
                          Seller ({it.code}) · {it.sellerName || 'Creator'}
                        </p>
                        <p className="text-[#66616f] break-words">
                          {it.sellerArea || 'Pickup area to confirm'}
                        </p>
                      </div>
                      {it.sellerPhone ? (
                        <a
                          href={`tel:${it.sellerPhone}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#8a6420] text-white font-semibold whitespace-nowrap shrink-0"
                        >
                          <Phone size={12} /> {it.sellerPhone}
                        </a>
                      ) : (
                        <span className="text-[11px] text-[#66616f] shrink-0">No phone</span>
                      )}
                    </div>
                  ))}
                </div>

                {order.totalEtb > 0 && (
                  <p className="text-[11px] text-[#66616f] tabular-nums">
                    Seller net payout: <b className="text-[#1d1b22]">{fmtEtb(order.sellerPayoutEtb)}</b>{' '}
                    · VidVibe fee: <b className="text-[#1b4332]">{fmtEtb(order.brokerFeeEtb)}</b>
                  </p>
                )}

                <div className="flex gap-2">
                  <input
                    value={noteDrafts[order.id] ?? order.brokerNote ?? ''}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    placeholder="Broker note visible to buyer (e.g. driver arriving 3 PM)"
                    className="flex-1 min-w-0 rounded-xl px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSaveNote(order)}
                    className="px-3 py-2 rounded-xl bg-[#efebe4] text-[#1d1b22] text-xs font-semibold shrink-0 disabled:opacity-50"
                  >
                    Save
                  </button>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  {nextStep && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatus(order, nextStep.status)}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-[#17201b] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      {nextStep.label}
                    </button>
                  )}
                  {order.status !== 'cancelled' && order.status !== 'settled' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatus(order, 'cancelled')}
                      className="py-2.5 px-3 rounded-xl border border-[#d9d3c7] text-[#66616f] text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {section === 'listings' && (
        <div className="space-y-3">
          {!items.length && (
            <div className="rounded-2xl border border-[#e4ded2] bg-white p-6 text-center text-sm text-[#66616f]">
              No seller listings submitted yet.
            </div>
          )}
          {items.map((item) => {
            const isBusy = busyId === item.id;
            const feeVal = feeDrafts[item.id] ?? String(item.commissionRate ?? cloud.BROKER_DEFAULT_FEE_PCT);
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-[#e4ded2] bg-white p-3.5 space-y-2.5 text-[#1d1b22]"
              >
                <div className="flex gap-3">
                  <div className="w-20 h-20 rounded-xl bg-[#efebe4] overflow-hidden shrink-0 flex items-center justify-center">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package size={22} className="text-[#8a6420]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] text-[#66616f] tabular-nums">
                      {item.code} · {item.category} ·{' '}
                      <span
                        className={
                          item.status === 'approved'
                            ? 'text-[#1b4332] font-semibold'
                            : item.status === 'pending'
                            ? 'text-[#8a6420] font-semibold'
                            : 'text-[#9b2226] font-semibold'
                        }
                      >
                        {item.status === 'approved'
                          ? 'Live'
                          : item.status === 'pending'
                          ? 'Pending Review'
                          : item.status === 'rejected'
                          ? 'Rejected'
                          : 'Sold'}
                      </span>
                    </p>
                    <p className="text-sm font-bold truncate">{item.title}</p>
                    <p className="text-xs font-semibold tabular-nums">
                      {fmtEtb(item.priceEtb)} / {item.unit} · Stock {item.stock}
                    </p>
                    <p className="text-[11px] text-[#66616f] truncate mt-0.5">
                      Seller: {item.sellerName} · {item.sellerArea}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#efeae0]">
                  {item.sellerPhone ? (
                    <a
                      href={`tel:${item.sellerPhone}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b4332]"
                    >
                      <Phone size={12} /> {item.sellerPhone}
                    </a>
                  ) : (
                    <span className="text-xs text-[#66616f]">No phone</span>
                  )}

                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] text-[#66616f]" htmlFor={`fee-${item.id}`}>
                      Fee %
                    </label>
                    <input
                      id={`fee-${item.id}`}
                      type="number"
                      min={0}
                      max={30}
                      value={feeVal}
                      onChange={(e) =>
                        setFeeDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      className="w-14 rounded-lg px-2 py-1 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleItemAction(
                          item,
                          { commissionRate: Math.max(0, Math.min(30, Number(feeVal) || 0)) },
                          'Commission updated'
                        )
                      }
                      className="px-2 py-1 rounded-lg bg-[#efebe4] text-[11px] font-semibold"
                    >
                      Set
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {item.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleItemAction(item, { status: 'approved' }, `${item.code} is now live`)
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-xl bg-[#1b4332] text-white text-xs font-semibold"
                    >
                      <Check size={14} /> Approve
                    </button>
                  )}
                  {item.status !== 'rejected' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleItemAction(item, { status: 'rejected' }, `${item.code} rejected`)
                      }
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-[#d9d3c7] text-[#66616f] text-xs font-semibold"
                    >
                      <X size={14} /> Hide
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    aria-label="Toggle featured"
                    onClick={() =>
                      handleItemAction(
                        item,
                        { featured: !item.featured },
                        item.featured ? 'Removed from featured' : 'Marked as featured'
                      )
                    }
                    className={`p-2 rounded-xl border text-xs ${
                      item.featured
                        ? 'bg-[#f7e7be] border-[#d4af67] text-[#7a561a]'
                        : 'border-[#d9d3c7] text-[#66616f]'
                    }`}
                  >
                    <Star size={14} fill={item.featured ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    aria-label="Delete listing"
                    onClick={() => handleDelete(item)}
                    className="p-2 rounded-xl border border-[#d9d3c7] text-[#9b2226]"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {section === 'rules' && (
        <div className="rounded-2xl border border-[#e4ded2] bg-white p-4 space-y-3 text-[#1d1b22]">
          <div>
            <p className="text-sm font-bold">Firestore Security Rules</p>
            <p className="text-xs text-[#66616f] mt-1 leading-relaxed">
              Paste these rules inside Firebase Console → Firestore Database → Rules so only you (
              <b>{cloud.OWNER_EMAIL}</b>) can read all orders and approve listings.
            </p>
          </div>
          <pre className="rounded-xl bg-[#17201b] text-[#e6cc8f] p-3 text-[10px] leading-relaxed overflow-x-auto select-all">
            {RULES_SNIPPET}
          </pre>
          <button
            type="button"
            onClick={copyRules}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#17201b] text-white text-xs font-semibold"
          >
            <Copy size={14} /> Copy Firestore Rules
          </button>
        </div>
      )}
    </div>
  );
}
