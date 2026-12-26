import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ImagePlus,
  Minus,
  Package,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import heroImg from '../assets/images/aleta_wondo_hero_1798275124646.jpg';
import coffeeImg from '../assets/images/cat_coffee_sidama_1798275124534.jpg';
import produceImg from '../assets/images/cat_fresh_produce_1798275126936.jpg';
import groceriesImg from '../assets/images/cat_groceries_staples_1798275127362.jpg';
import electronicsImg from '../assets/images/cat_electronics_home_1798275127656.jpg';
import fashionImg from '../assets/images/cat_fashion_textiles_1798275126741.jpg';
import * as cloud from '../cloud';
import type {
  FeedPost,
  HypermarketCategory,
  HypermarketItem,
  HypermarketOrder,
  HypermarketOrderItem,
  HypermarketOrderStatus,
  HypermarketPaymentMethod,
} from '../types';
import { HypermarketAdmin } from './HypermarketAdmin';

type MarketTab = 'market' | 'sell' | 'orders' | 'admin';

interface CartEntry {
  item: HypermarketItem;
  qty: number;
}

const CATEGORIES: HypermarketCategory[] = [
  'Coffee & Spices',
  'Fresh Produce',
  'Groceries',
  'Electronics',
  'Fashion',
  'Home & Living',
];

const DEPARTMENTS: { category: HypermarketCategory; label: string; image: string }[] = [
  { category: 'Coffee & Spices', label: 'Coffee & Spices', image: coffeeImg },
  { category: 'Fresh Produce', label: 'Fresh Produce', image: produceImg },
  { category: 'Groceries', label: 'Groceries', image: groceriesImg },
  { category: 'Electronics', label: 'Electronics', image: electronicsImg },
  { category: 'Fashion', label: 'Fashion', image: fashionImg },
];

const CATEGORY_FALLBACK: Record<HypermarketCategory, string> = {
  'Coffee & Spices': coffeeImg,
  'Fresh Produce': produceImg,
  Groceries: groceriesImg,
  Electronics: electronicsImg,
  Fashion: fashionImg,
  'Home & Living': groceriesImg,
};

const ORDER_STATUS_TEXT: Record<HypermarketOrderStatus, string> = {
  pending_broker: 'Awaiting VidVibe Confirmation',
  confirmed: 'Confirmed by Management',
  picked_up: 'Picked Up · In Transit',
  delivered: 'Delivered',
  settled: 'Completed & Settled',
  cancelled: 'Cancelled',
};

const fmtEtb = (n: number) => `${Math.round(n).toLocaleString('en-US')} ETB`;

function ProductImage({
  src,
  alt,
  category,
  className = 'w-full h-full object-cover',
}: {
  src?: string;
  alt: string;
  category?: HypermarketCategory;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  const fallback = category ? CATEGORY_FALLBACK[category] : groceriesImg;
  const effectiveSrc = !broken && src ? src : fallback;

  return effectiveSrc ? (
    <img
      src={effectiveSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={className}
    />
  ) : (
    <div className="w-full h-full bg-[#efebe4] flex items-center justify-center text-[#8a6420]">
      <Package size={24} />
    </div>
  );
}

interface HypermarketViewProps {
  me: cloud.User | null;
  marketVideos: FeedPost[];
  toast: (msg: string) => void;
}

export function HypermarketView({ me, marketVideos, toast }: HypermarketViewProps) {
  const isAdmin = cloud.isMarketAdmin(me);

  const [activeTab, setActiveTab] = useState<MarketTab>('market');
  const [ordersSubTab, setOrdersSubTab] = useState<'purchases' | 'listings' | 'sales'>(
    'purchases'
  );
  const [items, setItems] = useState<HypermarketItem[]>([]);
  const [orders, setOrders] = useState<HypermarketOrder[]>([]);
  const [rulesBlocked, setRulesBlocked] = useState(false);

  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<'All' | HypermarketCategory>('All');
  const [detailItem, setDetailItem] = useState<HypermarketItem | null>(null);
  const [detailQty, setDetailQty] = useState(1);

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [quotePost, setQuotePost] = useState<FeedPost | null>(null);
  const [receiptCode, setReceiptCode] = useState<string | null>(null);

  // Checkout fields
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [deliveryArea, setDeliveryArea] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [paymentMethod, setPaymentMethod] =
    useState<HypermarketPaymentMethod>('cash_on_delivery');
  const [placingOrder, setPlacingOrder] = useState(false);

  // Sell form fields
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sellFile, setSellFile] = useState<File | null>(null);
  const [sellPreview, setSellPreview] = useState<string>('');
  const [sellTitle, setSellTitle] = useState('');
  const [sellDesc, setSellDesc] = useState('');
  const [sellCat, setSellCat] = useState<HypermarketCategory>('Coffee & Spices');
  const [sellCondition, setSellCondition] = useState<'New' | 'Fresh Harvest' | 'Used'>(
    'Fresh Harvest'
  );
  const [sellPrice, setSellPrice] = useState('');
  const [sellUnit, setSellUnit] = useState('1 kg');
  const [sellStock, setSellStock] = useState('10');
  const [sellerName, setSellerName] = useState('');
  const [sellerPhone, setSellerPhone] = useState('');
  const [sellerArea, setSellerArea] = useState('');
  const [submittingListing, setSubmittingListing] = useState(false);

  useEffect(() => {
    if (me?.displayName) {
      setBuyerName((prev) => prev || me.displayName || '');
      setSellerName((prev) => prev || me.displayName || '');
    }
  }, [me?.displayName]);

  useEffect(() => {
    return cloud.watchHypermarketItems(setItems, (denied) => {
      if (denied) setRulesBlocked(true);
    });
  }, []);

  useEffect(() => {
    if (!me) {
      setOrders([]);
      return;
    }
    return cloud.watchHypermarketOrders(setOrders, (denied) => {
      if (denied) setRulesBlocked(true);
    });
  }, [me]);

  useEffect(() => {
    return () => {
      if (sellPreview) URL.revokeObjectURL(sellPreview);
    };
  }, [sellPreview]);

  const approvedItems = useMemo(
    () =>
      items
        .filter((i) => i.status === 'approved')
        .sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || b.created - a.created),
    [items]
  );

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return approvedItems.filter((item) => {
      const catOk = selectedCat === 'All' || item.category === selectedCat;
      const textOk =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [approvedItems, selectedCat, search]);

  const myPurchases = useMemo(
    () => (me ? orders.filter((o) => o.buyerUid === me.uid) : []),
    [orders, me]
  );

  const myListings = useMemo(
    () => (me ? items.filter((i) => i.sellerUid === me.uid) : []),
    [items, me]
  );

  const mySales = useMemo(
    () =>
      me
        ? orders
            .map((order) => {
              const mine = order.items.filter((it) => it.sellerUid === me.uid);
              if (!mine.length) return null;
              const gross = mine.reduce((s, it) => s + it.priceEtb * it.qty, 0);
              const fee = Math.round(
                mine.reduce(
                  (s, it) =>
                    s +
                    it.priceEtb *
                      it.qty *
                      ((it.commissionRate ?? cloud.BROKER_DEFAULT_FEE_PCT) / 100),
                  0
                )
              );
              return { order, mine, netPayout: Math.max(0, gross - fee) };
            })
            .filter(
              (x): x is { order: HypermarketOrder; mine: HypermarketOrderItem[]; netPayout: number } =>
                !!x
            )
        : [],
    [orders, me]
  );

  const cartCount = cart.reduce((sum, entry) => sum + entry.qty, 0);
  const cartSubtotal = cart.reduce((sum, entry) => sum + entry.item.priceEtb * entry.qty, 0);

  const pendingAdminCount =
    items.filter((i) => i.status === 'pending').length +
    orders.filter((o) => o.status === 'pending_broker').length;

  const addToCart = (item: HypermarketItem, qty = 1) => {
    setCart((prev) => {
      const existing = prev.find((e) => e.item.id === item.id);
      if (existing) {
        return prev.map((e) =>
          e.item.id === item.id
            ? { ...e, qty: Math.min(item.stock || 99, e.qty + qty) }
            : e
        );
      }
      return [...prev, { item, qty: Math.min(item.stock || 99, qty) }];
    });
    toast(`Added ${item.title} to bag`);
  };

  const updateCartQty = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((e) => (e.item.id === itemId ? { ...e, qty: e.qty + delta } : e))
        .filter((e) => e.qty > 0)
    );
  };

  const handlePlaceOrder = async () => {
    if (!me) {
      cloud.login();
      return;
    }
    if (!buyerName.trim() || !buyerPhone.trim() || !deliveryArea.trim()) {
      toast('Enter your name, phone, and delivery location.');
      return;
    }
    const orderItems: HypermarketOrderItem[] = quotePost
      ? [
          {
            itemId: `post_${quotePost.id}`,
            code: `MV-${quotePost.id.slice(-4)}`,
            title: quotePost.caption?.trim() || 'Market Video Item',
            priceEtb: 0,
            unit: 'request',
            qty: 1,
            imageUrl: quotePost.kind === 'image' ? quotePost.src : '',
            sellerUid: quotePost.uid || '',
            sellerName: quotePost.creator || 'Creator',
            sellerPhone: quotePost.phone || '',
            sellerArea: 'Confirm via Management',
            commissionRate: cloud.BROKER_DEFAULT_FEE_PCT,
            isQuote: true,
          },
        ]
      : cart.map(({ item, qty }) => ({
          itemId: item.id,
          code: item.code,
          title: item.title,
          priceEtb: item.priceEtb,
          unit: item.unit,
          qty,
          imageUrl: item.imageUrl,
          sellerUid: item.sellerUid,
          sellerName: item.sellerName,
          sellerPhone: item.sellerPhone,
          sellerArea: item.sellerArea,
          commissionRate: item.commissionRate ?? cloud.BROKER_DEFAULT_FEE_PCT,
        }));

    if (!orderItems.length) return;

    setPlacingOrder(true);
    const res = await cloud.createHypermarketOrder({
      buyerName,
      buyerPhone,
      deliveryArea,
      deliveryNote,
      paymentMethod,
      items: orderItems,
    });
    setPlacingOrder(false);

    if (!res.ok) {
      toast(res.error || 'Could not place order.');
      return;
    }
    if (!quotePost) setCart([]);
    setQuotePost(null);
    setDeliveryNote('');
    setReceiptCode(res.orderCode || 'VV-ORDER');
  };

  const handleSelectSellFile = (file: File | null) => {
    if (sellPreview) URL.revokeObjectURL(sellPreview);
    if (!file) {
      setSellFile(null);
      setSellPreview('');
      return;
    }
    setSellFile(file);
    setSellPreview(URL.createObjectURL(file));
  };

  const handleSubmitListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me) {
      cloud.login();
      return;
    }
    const priceNum = Number(sellPrice);
    if (!sellTitle.trim() || !Number.isFinite(priceNum) || priceNum <= 0) {
      toast('Enter a product name and valid ETB price.');
      return;
    }
    if (!sellerName.trim() || !sellerPhone.trim() || !sellerArea.trim()) {
      toast('Provide your private contact details for VidVibe Management.');
      return;
    }

    setSubmittingListing(true);
    let imageUrl = '';
    if (sellFile) {
      try {
        imageUrl = await cloud.uploadImage(sellFile);
      } catch (err) {
        setSubmittingListing(false);
        toast((err as Error)?.message || 'Photo upload failed.');
        return;
      }
    }

    const res = await cloud.createHypermarketItem({
      title: sellTitle,
      description: sellDesc,
      category: sellCat,
      condition: sellCondition,
      priceEtb: priceNum,
      unit: sellUnit,
      stock: Number(sellStock) || 1,
      imageUrl,
      sellerName,
      sellerPhone,
      sellerArea,
    });
    setSubmittingListing(false);

    if (!res.ok) {
      toast(res.error || 'Could not submit listing.');
      return;
    }

    handleSelectSellFile(null);
    setSellTitle('');
    setSellDesc('');
    setSellPrice('');
    setSellUnit('1 kg');
    setSellStock('10');
    toast(
      res.status === 'approved'
        ? `Published live as ${res.code}!`
        : `Submitted (${res.code}). Pending VidVibe Management approval.`
    );
    setActiveTab(res.status === 'approved' ? 'market' : 'orders');
    if (res.status !== 'approved') setOrdersSubTab('listings');
  };

  const sellPriceNum = Number(sellPrice) || 0;
  const estBrokerFee = Math.round(sellPriceNum * (cloud.BROKER_DEFAULT_FEE_PCT / 100));
  const estSellerPayout = Math.max(0, sellPriceNum - estBrokerFee);

  return (
    <div className="absolute inset-0 overflow-y-auto bg-[#faf8f5] text-[#1d1b22] pt-14 pb-8 no-scrollbar">
      <div className="px-3.5 space-y-4">
        {/* Hero Banner */}
        <div className="relative rounded-3xl overflow-hidden bg-[#17201b] text-[#faf8f5]">
          <div className="relative aspect-[16/9] w-full">
            <img
              src={heroImg}
              alt="Aleta Wondo Online Hypermarket showcase"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#101814]/95 via-[#101814]/45 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 space-y-1">
              <p className="text-[11px] font-medium tracking-wide text-[#e6cc8f]">
                VidVibe Managed Marketplace · Sidama
              </p>
              <h2
                className="text-xl font-bold leading-snug text-white"
                style={{ fontFamily: '"Noto Serif Ethiopic", "Outfit", serif' }}
              >
                አለታ ወንዶ ኦንላይን ሃይፐር ማርኬት
              </h2>
              <p className="text-[11px] text-white/85 leading-relaxed">
                Aleta Wondo Online Hypermarket · All orders &amp; payments go through VidVibe
                Management.
              </p>
            </div>
          </div>

          <div className="px-4 py-2.5 flex items-center justify-between gap-2 bg-[#17201b] border-t border-white/10">
            <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-[#e6cc8f]">
              <ShieldCheck size={14} className="shrink-0" />
              <span className="truncate">No direct buyer–seller contact</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setQuotePost(null);
                  setReceiptCode(null);
                  setCartOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/12 text-white text-[11px] font-semibold whitespace-nowrap"
              >
                <ShoppingBag size={13} />
                <span className="tabular-nums">{cartCount}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sell')}
                className="px-3 py-1.5 rounded-lg bg-[#d4af67] text-[#17201b] text-[11px] font-bold whitespace-nowrap"
              >
                Sell Item
              </button>
            </div>
          </div>
        </div>

        {/* Workspace Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#efebe4]">
          {(
            [
              ['market', 'Market'],
              ['sell', 'Sell'],
              ['orders', 'Orders'],
              ...(isAdmin ? [['admin', pendingAdminCount > 0 ? `Admin (${pendingAdminCount})` : 'Admin'] as const] : []),
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setActiveTab(k as MarketTab)}
              className={`flex-1 py-2 px-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                activeTab === k
                  ? 'bg-white text-[#17201b] shadow-sm'
                  : 'text-[#66616f] hover:text-[#17201b]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'market' && (
          <div className="space-y-4">
            {/* Search & Category Filter */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#66616f] pointer-events-none"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search coffee, honey, phones, clothing..."
                  className="w-full rounded-xl pl-9 pr-9 py-2.5 text-sm"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#66616f] p-1"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(['All', ...CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCat(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition border ${
                      selectedCat === cat
                        ? 'bg-[#17201b] border-[#17201b] text-white'
                        : 'bg-white border-[#e4ded2] text-[#4c4654]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Departments Visual Shelf */}
            {selectedCat === 'All' && !search.trim() && (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-sm font-bold text-[#17201b]">Departments</h3>
                  <span className="text-[11px] text-[#66616f]">Managed in Aleta Wondo</span>
                </div>
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {DEPARTMENTS.map((dept) => (
                    <button
                      key={dept.category}
                      type="button"
                      onClick={() => setSelectedCat(dept.category)}
                      className="w-32 shrink-0 text-left group"
                    >
                      <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#efebe4] mb-1.5">
                        <img
                          src={dept.image}
                          alt={dept.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      </div>
                      <p className="text-xs font-semibold text-[#1d1b22] truncate">{dept.label}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Listings Grid */}
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-bold text-[#17201b]">
                  {selectedCat === 'All' ? 'Marketplace Listings' : selectedCat}
                </h3>
                <span className="text-[11px] text-[#66616f] tabular-nums">
                  {visibleItems.length} {visibleItems.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              {visibleItems.length > 0 ? (
                <div className="grid grid-cols-2 gap-3">
                  {visibleItems.map((item) => (
                    <article
                      key={item.id}
                      className="flex flex-col rounded-2xl bg-white border border-[#e8e2d6] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setDetailItem(item);
                          setDetailQty(1);
                        }}
                        className="aspect-[4/3] w-full bg-[#efebe4] overflow-hidden text-left"
                      >
                        <ProductImage
                          src={item.imageUrl}
                          alt={item.title}
                          category={item.category}
                        />
                      </button>
                      <div className="flex flex-col flex-1 p-2.5 gap-1">
                        <p className="text-[10px] text-[#66616f] truncate tabular-nums">
                          {item.category} · {item.code}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailItem(item);
                            setDetailQty(1);
                          }}
                          className="text-left text-xs font-bold text-[#1d1b22] leading-snug line-clamp-2 min-h-[2.1em]"
                        >
                          {item.title}
                        </button>
                        <p className="text-xs font-extrabold text-[#1b4332] tabular-nums mt-auto pt-1">
                          {fmtEtb(item.priceEtb)}
                          <span className="font-normal text-[10px] text-[#66616f]">
                            {' '}
                            / {item.unit}
                          </span>
                        </p>
                        <div className="flex items-center justify-between gap-1 pt-1.5 mt-1 border-t border-[#f0ece3]">
                          <span className="text-[10px] text-[#8a6420] font-medium truncate">
                            Via VidVibe
                          </span>
                          <button
                            type="button"
                            aria-label={`Add ${item.title} to bag`}
                            onClick={() => addToCart(item, 1)}
                            className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-[#17201b] text-white text-[11px] font-semibold shrink-0"
                          >
                            <Plus size={12} /> Add
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-[#e4ded2] bg-white p-6 text-center space-y-2.5">
                  <p className="text-sm font-bold text-[#17201b]">
                    {rulesBlocked
                      ? 'Marketplace setup needed'
                      : selectedCat === 'All' && !search.trim()
                      ? 'Ready for the first verified listing'
                      : 'No matching items found'}
                  </p>
                  <p className="text-xs text-[#66616f] leading-relaxed max-w-xs mx-auto">
                    {rulesBlocked
                      ? 'The owner needs to add hypermarketItems & hypermarketOrders rules in Firebase Console.'
                      : 'List coffee, honey, fresh produce, electronics, or fashion. VidVibe Management handles every buyer and seller privately.'}
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {selectedCat !== 'All' || search.trim() ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCat('All');
                          setSearch('');
                        }}
                        className="px-4 py-2 rounded-xl border border-[#d9d3c7] text-xs font-semibold text-[#1d1b22]"
                      >
                        Show all
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setActiveTab('sell')}
                      className="px-4 py-2 rounded-xl bg-[#17201b] text-white text-xs font-semibold"
                    >
                      Sell an item
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Brokered Video Showcase (Market Posts from Feed — Seller phone strictly hidden) */}
            {marketVideos.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-[#e8e2d6]">
                <div>
                  <h3 className="text-sm font-bold text-[#17201b]">Video Showcase</h3>
                  <p className="text-[11px] text-[#66616f]">
                    Seller contacts are kept private. Request any item through VidVibe Management.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {marketVideos.map((v) => (
                    <article
                      key={v.id}
                      className="flex flex-col rounded-2xl bg-white border border-[#e8e2d6] overflow-hidden"
                    >
                      <div className="aspect-[4/3] w-full bg-black overflow-hidden">
                        {v.kind === 'image' ? (
                          <img
                            src={v.src}
                            alt={v.caption || 'Market showcase'}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <video
                            src={v.src}
                            controls
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover bg-black"
                          />
                        )}
                      </div>
                      <div className="p-2.5 flex flex-col flex-1 gap-1.5">
                        <p className="text-[10px] text-[#66616f] tabular-nums">
                          Verified Showcase · MV-{v.id.slice(-4)}
                        </p>
                        <p className="text-xs font-semibold text-[#1d1b22] line-clamp-2 min-h-[2.1em]">
                          {v.caption || 'Featured product showcase'}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            if (!me) {
                              cloud.login();
                              return;
                            }
                            setQuotePost(v);
                            setReceiptCode(null);
                            setCartOpen(true);
                          }}
                          className="mt-auto w-full py-2 rounded-xl bg-[#1b4332] text-white text-[11px] font-semibold"
                        >
                          Order via VidVibe
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'sell' && (
          <form
            onSubmit={handleSubmitListing}
            className="rounded-2xl border border-[#e8e2d6] bg-white p-4 space-y-3.5"
          >
            <div>
              <h3 className="text-base font-bold text-[#17201b]">Sell through VidVibe</h3>
              <p className="text-xs text-[#66616f] mt-0.5 leading-relaxed">
                Your name and phone are never shown publicly. Buyers order through VidVibe
                Management, and we coordinate pickup &amp; payout with you.
              </p>
            </div>

            {!me && (
              <div className="rounded-xl bg-[#faf8f5] border border-[#e4ded2] p-3 flex items-center justify-between gap-2">
                <p className="text-xs text-[#4c4654]">Sign in to submit your listing.</p>
                <button
                  type="button"
                  onClick={cloud.login}
                  className="px-3 py-1.5 rounded-lg bg-[#17201b] text-white text-xs font-semibold shrink-0"
                >
                  Sign In
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleSelectSellFile(e.target.files?.[0] || null)}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full aspect-[16/9] rounded-2xl border border-dashed border-[#c9b997] bg-[#faf8f5] overflow-hidden flex flex-col items-center justify-center gap-1.5 text-[#66616f]"
            >
              {sellPreview ? (
                <img
                  src={sellPreview}
                  alt="Selected product preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <>
                  <ImagePlus size={22} className="text-[#8a6420]" />
                  <span className="text-xs font-semibold text-[#1d1b22]">Upload product photo</span>
                  <span className="text-[11px]">Optional · Clear daylight photo recommended</span>
                </>
              )}
            </button>

            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#4c4654] mb-1">
                  Product Title
                </label>
                <input
                  value={sellTitle}
                  onChange={(e) => setSellTitle(e.target.value)}
                  placeholder="e.g. Organic Sidama Washed Coffee"
                  className="w-full rounded-xl px-3 py-2.5 text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#4c4654] mb-1">
                    Category
                  </label>
                  <select
                    value={sellCat}
                    onChange={(e) => setSellCat(e.target.value as HypermarketCategory)}
                    className="w-full rounded-xl px-2.5 py-2.5 text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#4c4654] mb-1">
                    Condition
                  </label>
                  <select
                    value={sellCondition}
                    onChange={(e) =>
                      setSellCondition(e.target.value as 'New' | 'Fresh Harvest' | 'Used')
                    }
                    className="w-full rounded-xl px-2.5 py-2.5 text-xs"
                  >
                    <option value="Fresh Harvest">Fresh Harvest</option>
                    <option value="New">New</option>
                    <option value="Used">Used</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#4c4654] mb-1">
                    Price (ETB)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={sellPrice}
                    onChange={(e) => setSellPrice(e.target.value)}
                    placeholder="850"
                    className="w-full rounded-xl px-3 py-2.5 text-sm tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#4c4654] mb-1">
                    Unit
                  </label>
                  <input
                    value={sellUnit}
                    onChange={(e) => setSellUnit(e.target.value)}
                    placeholder="1 kg"
                    className="w-full rounded-xl px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#4c4654] mb-1">
                    Stock
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={sellStock}
                    onChange={(e) => setSellStock(e.target.value)}
                    className="w-full rounded-xl px-3 py-2.5 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#4c4654] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={sellDesc}
                  onChange={(e) => setSellDesc(e.target.value)}
                  placeholder="Origin, quality, packaging, or delivery notes..."
                  className="w-full rounded-xl px-3 py-2 text-sm resize-none"
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#faf8f5] border border-[#e4ded2] p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#17201b]">
                <ShieldCheck size={14} className="text-[#1b4332]" />
                Private Contact (VidVibe Management Only)
              </div>
              <input
                value={sellerName}
                onChange={(e) => setSellerName(e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-xl px-3 py-2 text-sm"
                required
              />
              <input
                type="tel"
                value={sellerPhone}
                onChange={(e) => setSellerPhone(e.target.value)}
                placeholder="Your phone number (e.g. 09...)"
                className="w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                required
              />
              <input
                value={sellerArea}
                onChange={(e) => setSellerArea(e.target.value)}
                placeholder="Pickup area in Aleta Wondo (Kebele / landmark)"
                className="w-full rounded-xl px-3 py-2 text-sm"
                required
              />
            </div>

            {sellPriceNum > 0 && (
              <div className="flex items-center justify-between text-xs px-1 tabular-nums">
                <span className="text-[#66616f]">
                  VidVibe broker fee ({cloud.BROKER_DEFAULT_FEE_PCT}%): {fmtEtb(estBrokerFee)}
                </span>
                <span className="font-bold text-[#1b4332]">
                  You receive: {fmtEtb(estSellerPayout)}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={submittingListing}
              className="w-full py-3 rounded-xl bg-[#17201b] text-white text-sm font-bold disabled:opacity-50"
            >
              {submittingListing
                ? 'Submitting...'
                : isAdmin
                ? 'Publish to Hypermarket'
                : 'Submit for Management Approval'}
            </button>
          </form>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-3">
            {!me ? (
              <div className="rounded-2xl border border-[#e4ded2] bg-white p-6 text-center space-y-3">
                <p className="text-sm font-bold text-[#17201b]">Track your orders &amp; listings</p>
                <p className="text-xs text-[#66616f]">
                  Sign in to see purchases, seller submissions, and status updates from VidVibe
                  Management.
                </p>
                <button
                  type="button"
                  onClick={cloud.login}
                  className="px-5 py-2.5 rounded-xl bg-[#17201b] text-white text-xs font-bold"
                >
                  Sign In with Google
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#efebe4]">
                  {(
                    [
                      ['purchases', `Purchases (${myPurchases.length})`],
                      ['listings', `My Listings (${myListings.length})`],
                      ['sales', `Sales (${mySales.length})`],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setOrdersSubTab(k)}
                      className={`flex-1 py-2 px-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                        ordersSubTab === k
                          ? 'bg-white text-[#17201b] shadow-sm'
                          : 'text-[#66616f] hover:text-[#17201b]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {ordersSubTab === 'purchases' && (
                  <div className="space-y-2.5">
                    {!myPurchases.length && (
                      <div className="rounded-2xl border border-[#e4ded2] bg-white p-6 text-center text-xs text-[#66616f]">
                        You have not placed any orders yet.
                      </div>
                    )}
                    {myPurchases.map((order) => (
                      <article
                        key={order.id}
                        className="rounded-2xl border border-[#e8e2d6] bg-white p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold tabular-nums">{order.orderCode}</p>
                            <p className="text-xs font-semibold text-[#1b4332]">
                              {ORDER_STATUS_TEXT[order.status]}
                            </p>
                          </div>
                          <p className="text-sm font-bold tabular-nums">
                            {order.totalEtb > 0 ? fmtEtb(order.totalEtb) : 'Quote requested'}
                          </p>
                        </div>
                        <div className="space-y-1 pt-2 border-t border-[#f0ece3] text-xs">
                          {order.items.map((it, idx) => (
                            <p key={idx} className="text-[#4c4654] tabular-nums">
                              {it.qty} × {it.title} ({it.code})
                            </p>
                          ))}
                        </div>
                        <p className="text-[11px] text-[#66616f]">
                          Delivery handled privately by VidVibe Management.
                          {order.brokerNote ? ` Note: ${order.brokerNote}` : ''}
                        </p>
                      </article>
                    ))}
                  </div>
                )}

                {ordersSubTab === 'listings' && (
                  <div className="space-y-2.5">
                    {!myListings.length && (
                      <div className="rounded-2xl border border-[#e4ded2] bg-white p-6 text-center text-xs text-[#66616f]">
                        You have not submitted any products yet.
                      </div>
                    )}
                    {myListings.map((item) => (
                      <article
                        key={item.id}
                        className="rounded-2xl border border-[#e8e2d6] bg-white p-3 flex gap-3 items-center"
                      >
                        <div className="w-16 h-16 rounded-xl bg-[#efebe4] overflow-hidden shrink-0">
                          <ProductImage
                            src={item.imageUrl}
                            alt={item.title}
                            category={item.category}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[10px] text-[#66616f] tabular-nums">
                            {item.code} ·{' '}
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
                          <p className="text-xs font-bold truncate">{item.title}</p>
                          <p className="text-xs text-[#1b4332] font-semibold tabular-nums">
                            {fmtEtb(item.priceEtb)} / {item.unit}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="Remove listing"
                          onClick={async () => {
                            const res = await cloud.deleteHypermarketItem(item.id);
                            if (res.ok) toast('Listing removed');
                            else toast(res.error || 'Could not remove');
                          }}
                          className="p-2 rounded-lg text-[#9b2226] shrink-0"
                        >
                          <Trash2 size={15} />
                        </button>
                      </article>
                    ))}
                  </div>
                )}

                {ordersSubTab === 'sales' && (
                  <div className="space-y-2.5">
                    {!mySales.length && (
                      <div className="rounded-2xl border border-[#e4ded2] bg-white p-6 text-center text-xs text-[#66616f]">
                        No incoming broker orders for your listings yet.
                      </div>
                    )}
                    {mySales.map(({ order, mine, netPayout }) => (
                      <article
                        key={order.id}
                        className="rounded-2xl border border-[#e8e2d6] bg-white p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold tabular-nums">{order.orderCode}</p>
                            <p className="text-xs font-semibold text-[#1b4332]">
                              {ORDER_STATUS_TEXT[order.status]}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] text-[#66616f]">Your payout</p>
                            <p className="text-sm font-bold text-[#1b4332] tabular-nums">
                              {netPayout > 0 ? fmtEtb(netPayout) : 'Pending quote'}
                            </p>
                          </div>
                        </div>
                        {mine.map((it, idx) => (
                          <p key={idx} className="text-xs text-[#4c4654] tabular-nums">
                            {it.qty} × {it.title} ({it.code})
                          </p>
                        ))}
                        <p className="text-[11px] text-[#66616f] pt-1 border-t border-[#f0ece3]">
                          Buyer details are private. Prepare item for pickup by VidVibe Management.
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'admin' && isAdmin && (
          <HypermarketAdmin
            items={items}
            orders={orders}
            rulesBlocked={rulesBlocked}
            toast={toast}
          />
        )}
      </div>

      {/* Product Detail Bottom Sheet */}
      {detailItem && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/55"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-t-3xl bg-[#faf8f5] text-[#1d1b22]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[4/3] w-full bg-[#efebe4]">
              <ProductImage
                src={detailItem.imageUrl}
                alt={detailItem.title}
                category={detailItem.category}
              />
              <button
                type="button"
                aria-label="Close product details"
                onClick={() => setDetailItem(null)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <p className="text-xs text-[#66616f] tabular-nums">
                  {detailItem.category} · {detailItem.condition} · {detailItem.code}
                </p>
                <h3 className="text-lg font-bold text-[#17201b] mt-0.5">{detailItem.title}</h3>
                <p className="text-xl font-extrabold text-[#1b4332] tabular-nums mt-1">
                  {fmtEtb(detailItem.priceEtb)}
                  <span className="text-xs font-normal text-[#66616f]"> / {detailItem.unit}</span>
                </p>
              </div>

              {detailItem.description && (
                <p className="text-sm text-[#4c4654] leading-relaxed">{detailItem.description}</p>
              )}

              <div className="rounded-xl bg-[#efebe4] p-3 flex items-start gap-2 text-xs text-[#3b3642]">
                <ShieldCheck size={16} className="text-[#1b4332] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Brokered by <b>VidVibe Management</b>. Seller identity and phone stay private —
                  payment, inspection, and delivery are arranged directly with VidVibe.
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <div className="flex items-center rounded-xl border border-[#d9d3c7] bg-white">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                    className="p-2.5 text-[#17201b]"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="w-8 text-center text-sm font-bold tabular-nums">
                    {detailQty}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() =>
                      setDetailQty((q) => Math.min(detailItem.stock || 99, q + 1))
                    }
                    className="p-2.5 text-[#17201b]"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    addToCart(detailItem, detailQty);
                    setDetailItem(null);
                  }}
                  className="flex-1 py-3 rounded-xl border border-[#17201b] text-[#17201b] text-xs font-bold"
                >
                  Add to Bag
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addToCart(detailItem, detailQty);
                    setDetailItem(null);
                    setQuotePost(null);
                    setReceiptCode(null);
                    setCartOpen(true);
                  }}
                  className="flex-1 py-3 rounded-xl bg-[#17201b] text-white text-xs font-bold"
                >
                  Order Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cart & Broker Checkout Sheet */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/55"
          onClick={() => setCartOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-t-3xl bg-[#faf8f5] text-[#1d1b22] p-4 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#e4ded2] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#17201b]">
                  {receiptCode
                    ? 'Order Received'
                    : quotePost
                    ? 'Order via VidVibe Management'
                    : `Your Bag (${cartCount})`}
                </h3>
                <p className="text-[11px] text-[#66616f]">
                  Aleta Wondo Online Hypermarket · Brokered checkout
                </p>
              </div>
              <button
                type="button"
                aria-label="Close checkout"
                onClick={() => {
                  setCartOpen(false);
                  setReceiptCode(null);
                  setQuotePost(null);
                }}
                className="p-1.5 text-[#66616f]"
              >
                <X size={20} />
              </button>
            </div>

            {receiptCode ? (
              <div className="py-6 text-center space-y-3">
                <CheckCircle2 size={44} className="mx-auto text-[#1b4332]" />
                <p className="text-lg font-extrabold text-[#17201b] tabular-nums">{receiptCode}</p>
                <p className="text-xs text-[#4c4654] leading-relaxed max-w-xs mx-auto">
                  Your order has been sent to <b>VidVibe Management</b>. We will call you to
                  confirm availability, delivery fee, and payment — you never need to contact the
                  seller directly.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    setReceiptCode(null);
                    setActiveTab('orders');
                    setOrdersSubTab('purchases');
                  }}
                  className="px-6 py-2.5 rounded-xl bg-[#17201b] text-white text-xs font-bold"
                >
                  Track My Order
                </button>
              </div>
            ) : !quotePost && !cart.length ? (
              <div className="py-10 text-center space-y-2 text-sm text-[#66616f]">
                <ShoppingBag size={28} className="mx-auto text-[#c9b997]" />
                <p>Your bag is empty.</p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {quotePost ? (
                  <div className="rounded-xl bg-white border border-[#e4ded2] p-3 flex gap-3 items-center">
                    <div className="w-14 h-14 rounded-lg bg-[#efebe4] overflow-hidden shrink-0 flex items-center justify-center">
                      {quotePost.kind === 'image' ? (
                        <img
                          src={quotePost.src}
                          alt={quotePost.caption}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package size={20} className="text-[#8a6420]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-[#66616f] tabular-nums">
                        MV-{quotePost.id.slice(-4)} · Price confirmed by Management
                      </p>
                      <p className="text-xs font-bold line-clamp-2">
                        {quotePost.caption || 'Market Video Item'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {cart.map(({ item, qty }) => (
                      <div
                        key={item.id}
                        className="rounded-xl bg-white border border-[#e4ded2] p-2.5 flex items-center gap-2.5"
                      >
                        <div className="w-14 h-14 rounded-lg bg-[#efebe4] overflow-hidden shrink-0">
                          <ProductImage
                            src={item.imageUrl}
                            alt={item.title}
                            category={item.category}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold truncate">{item.title}</p>
                          <p className="text-[11px] text-[#1b4332] font-semibold tabular-nums">
                            {fmtEtb(item.priceEtb)} / {item.unit}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label="Decrease"
                            onClick={() => updateCartQty(item.id, -1)}
                            className="w-7 h-7 rounded-lg bg-[#efebe4] flex items-center justify-center"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="w-5 text-center text-xs font-bold tabular-nums">
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase"
                            onClick={() => updateCartQty(item.id, 1)}
                            className="w-7 h-7 rounded-lg bg-[#efebe4] flex items-center justify-center"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center justify-between text-sm font-bold pt-1 tabular-nums">
                      <span>Subtotal</span>
                      <span className="text-[#1b4332]">{fmtEtb(cartSubtotal)}</span>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5 pt-2 border-t border-[#e4ded2]">
                  <p className="text-xs font-bold text-[#17201b]">
                    Delivery Details (Shared only with VidVibe Management)
                  </p>
                  <input
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    type="tel"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="Your phone number (e.g. 09...)"
                    className="w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                  />
                  <input
                    value={deliveryArea}
                    onChange={(e) => setDeliveryArea(e.target.value)}
                    placeholder="Delivery address in Aleta Wondo (Kebele / landmark)"
                    className="w-full rounded-xl px-3 py-2 text-sm"
                  />
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as HypermarketPaymentMethod)
                    }
                    className="w-full rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="cash_on_delivery">Cash on Delivery (via VidVibe)</option>
                    <option value="telebirr_management">Telebirr (to VidVibe Management)</option>
                    <option value="cbe_management">CBE Transfer (to VidVibe Management)</option>
                  </select>
                  <input
                    value={deliveryNote}
                    onChange={(e) => setDeliveryNote(e.target.value)}
                    placeholder="Optional delivery note or preferred time"
                    className="w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="button"
                  disabled={placingOrder}
                  onClick={handlePlaceOrder}
                  className="w-full py-3 rounded-xl bg-[#17201b] text-white text-sm font-bold disabled:opacity-50"
                >
                  {placingOrder
                    ? 'Sending to VidVibe...'
                    : quotePost
                    ? 'Send Order Request via VidVibe'
                    : `Place Broker Order · ${fmtEtb(cartSubtotal)}`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
