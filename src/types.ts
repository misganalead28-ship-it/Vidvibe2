export type MediaKind = 'image' | 'video';

export type PostCategory = 'News' | 'Market' | 'Entertainment';

export interface TextStyle {
  font?: string;
  color?: string;
  back?: string;
  place?: string;
  size?: number;
  effect?: string;
}

export interface CommentRecord {
  who: string;
  what: string;
  at?: number;
}

export interface PostDoc {
  id: string;
  uid?: string;
  creator: string;
  username?: string;
  photo?: string;
  src: string;
  kind?: MediaKind;
  filter?: string;
  start?: number;
  end?: number;
  speed?: number;
  text?: string;
  textStyle?: TextStyle;
  music?: string;
  mute?: boolean;
  cat: PostCategory;
  caption: string;
  phone?: string;
  likedBy?: string[];
  comments?: CommentRecord[];
  created?: number;
}

export interface FeedPost {
  id: string;
  uid?: string;
  creator: string;
  username?: string;
  photo?: string;
  src: string;
  kind?: MediaKind;
  filter?: string;
  start?: number;
  end?: number;
  speed?: number;
  text?: string;
  textStyle?: TextStyle;
  music?: string;
  mute?: boolean;
  cat: PostCategory;
  caption: string;
  phone?: string;
  created?: number;
  likedBy: string[];
  liked: boolean;
  likes: number;
  mine: boolean;
  comments: [string, string][];
}

export interface PersonProfile {
  uid: string;
  name?: string;
  photo?: string;
  username?: string;
  bio?: string;
  link?: string;
  background?: string;
  following?: string[];
}

export interface MessageDoc {
  id: string;
  members: string[];
  from: string;
  text: string;
  at: number;
}

export interface SocialState {
  saved: string[];
  follows: string[];
}

export interface PublishPayload {
  textStyle: TextStyle;
  start: number;
  end: number;
  speed: number;
  text: string;
  music: string;
  musicFile: File | null;
  mute: boolean;
  filter: string;
  file: File;
  kind: MediaKind;
  cat: PostCategory;
  caption: string;
  phone: string;
  profile?: Partial<PersonProfile>;
}

export interface LiveGuest {
  uid: string;
  name: string;
  photo: string;
  joinedAt: number;
  muted?: boolean;
}

export interface LiveRoomDoc {
  id: string;
  hostUid: string;
  hostName: string;
  hostPhoto: string;
  title: string;
  active: boolean;
  viewers: string[];
  guests: LiveGuest[];
  guestRequests: LiveGuest[];
  invitedUids: string[];
  allowGuestRequests?: boolean;
  created: number;
  updated: number;
}

export interface LiveMessageDoc {
  id: string;
  uid: string;
  name: string;
  photo: string;
  text: string;
  at: number;
}

export interface LiveSignalDoc {
  id: string;
  from: string;
  to: string;
  type: 'offer' | 'answer' | 'ice';
  payload: string;
  at: number;
}

export type HypermarketCategory =
  | 'Coffee & Spices'
  | 'Fresh Produce'
  | 'Groceries'
  | 'Electronics'
  | 'Fashion'
  | 'Home & Living';

export type HypermarketItemStatus = 'pending' | 'approved' | 'rejected' | 'sold';

export interface HypermarketItem {
  id: string;
  code: string;
  title: string;
  description: string;
  category: HypermarketCategory;
  priceEtb: number;
  unit: string;
  stock: number;
  condition: 'New' | 'Fresh Harvest' | 'Used';
  imageUrl: string;
  status: HypermarketItemStatus;
  featured?: boolean;
  commissionRate: number;
  sellerUid: string;
  sellerName: string;
  sellerPhone: string;
  sellerArea: string;
  created: number;
  updated: number;
}

export type HypermarketOrderStatus =
  | 'pending_broker'
  | 'confirmed'
  | 'picked_up'
  | 'delivered'
  | 'settled'
  | 'cancelled';

export type HypermarketPaymentMethod =
  | 'cash_on_delivery'
  | 'telebirr_management'
  | 'cbe_management';

export interface HypermarketOrderItem {
  itemId: string;
  code: string;
  title: string;
  priceEtb: number;
  unit: string;
  qty: number;
  imageUrl: string;
  sellerUid: string;
  sellerName: string;
  sellerPhone: string;
  sellerArea: string;
  commissionRate: number;
  isQuote?: boolean;
}

export interface HypermarketOrder {
  id: string;
  orderCode: string;
  buyerUid: string;
  buyerName: string;
  buyerPhone: string;
  deliveryArea: string;
  deliveryNote: string;
  paymentMethod: HypermarketPaymentMethod;
  items: HypermarketOrderItem[];
  subtotalEtb: number;
  brokerFeeEtb: number;
  totalEtb: number;
  sellerPayoutEtb: number;
  status: HypermarketOrderStatus;
  brokerNote?: string;
  created: number;
  updated: number;
}

export type ListingType = 'sell' | 'buy';

export type ListingStatus = 'pending' | 'approved';

export type MarketCategory = 'house_sale' | 'car_sale' | 'used_goods' | 'house_rent';

export interface ListingDoc {
  id: string;
  uid: string;
  sellerName: string;
  type: ListingType;
  category?: MarketCategory;
  title: string;
  price: number;
  area: string;
  desc: string;
  phone?: string;
  photo: string;
  status: ListingStatus;
  created: number;
}

export interface NewListingInput {
  type: ListingType;
  category: MarketCategory;
  title: string;
  price: string;
  area: string;
  desc: string;
  phone: string;
  file: File | null;
}

export type OrderStatus = 'new' | 'accepted' | 'delivered' | 'completed' | 'cancelled';

export interface OrderDoc {
  id: string;
  listingId: string;
  title: string;
  qty: number;
  total: number;
  fee: number;
  feePaid: boolean;
  address: string;
  phone: string;
  buyerPhone?: string;
  sellerPhone?: string;
  sellerArea?: string;
  buyer: string;
  seller: string;
  buyerName: string;
  sellerName: string;
  members: string[];
  createdBy: string;
  status: OrderStatus;
  dealCode?: string;
  adminNote?: string;
  contactsReleased?: boolean;
  facilitatedBy?: string;
  created: number;
}
