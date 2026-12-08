/**
 * index.ts
 *
 * THE CONTRACT between the client and the server: the exact shape of every
 * Data Transfer Object that crosses the network, and the few rules both sides
 * have to agree on. The server's DTO functions promise to return these types
 * and the client's api.ts promises to receive them, so if one side changes a
 * field, the other side stops compiling instead of quietly breaking.
 */

export type Priority = 'High' | 'Medium' | 'Low';

/** most urgent first, which is the order the item modal offers them in */
export const PRIORITIES: readonly Priority[] = ['High', 'Medium', 'Low'];

export const DEFAULT_LIST_NAME = 'Untitled List';
export const MAX_NAME_LENGTH = 60;
export const MAX_DESCRIPTION_LENGTH = 200;

export const MIN_PASSWORD_LENGTH = 8;

/** the avatar images the server accepts, and how large they may be */
export const AVATAR_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];
export const MAX_AVATAR_BYTES = 1024 * 1024;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MAX_LIST_DESCRIPTION = 500;
export const MAX_NOTE_LENGTH = 200;
export const MAX_LIST_ITEMS = 100;

export function lowercaseEmail(email: string): string {
    return email.trim().toLowerCase();
}

export function validateEmail(email: string): string | null {
    return EMAIL.test(lowercaseEmail(email)) ? null : 'That is not an email address.';
}

export function validateUserName(userName: string): string | null {
    return userName.trim() === '' ? 'A user name is required.' : null;
}

export function validatePassword(password: string): string | null {
    return password.length >= MIN_PASSWORD_LENGTH ? null : `A password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
}

export function detectImageType(bytes: Uint8Array): string | null {
    const startsWith = (signature: number[], offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte);

    if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
    if (startsWith([0xff, 0xd8, 0xff])) return 'image/jpeg';
    if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';

    return null;
}

export function validateAvatar(bytes: Uint8Array): string | null {
    if (bytes.length > MAX_AVATAR_BYTES) return 'The image must be smaller than 1 MB.';
    if (detectImageType(bytes) === null) return 'An avatar must be a PNG, JPEG or WebP image.';

    return null;
}

export interface UserDTO {
    id: string;
    email: string;
    userName: string;
    sharePortfolio: boolean;
    avatarUrl: string | null;
}

export interface UserSummary {
    id: string;
    userName: string;
    avatarUrl: string | null;
}

/** one row of a list. Dates are YYYY-MM-DD strings. */
export interface ItemDTO {
    id: string;
    description: string;
    dateEntered: string;
    priority: Priority;
    targetDate: string | null;
    completed: boolean;
}

/** a whole list, sent only when it is opened for editing */
export interface ListDTO {
    id: string;
    name: string;
    items: ItemDTO[];
}

export interface RecommendationListMetadata {
    id: string;
    owner: string;
    description: string;
    symbols: string[];
    itemCount: number;
    likeCount: number;
    commentCount: number;
    publishedAt: string | null;
    updatedAt: string;
    ownerId: string;
}

export interface RecommendationListPage {
    items: RecommendationListMetadata[];
    total: number;
    page: number;
    pageSize: number;
}

// ratings

export type Rating = 'STRONG_BUY' | 'BUY' | 'HOLD' | 'SELL' | 'STRONG_SELL';

export const RATINGS: readonly Rating[] = ['STRONG_BUY', 'BUY', 'HOLD', 'SELL', 'STRONG_SELL'];

export const RATING_LABELS: Record<Rating, string> = {
    STRONG_BUY: 'Strong Buy', BUY: 'Buy', HOLD: 'Hold', SELL: 'Sell', STRONG_SELL: 'Strong Sell'
};

export type RatingValue = -2 | -1 | 0 | 1 | 2;

/** what each rating is worth in the Trending score, and the integer the database stores */
export const RATING_SCORES: Record<Rating, RatingValue> = {
    STRONG_BUY: 2, BUY: 1, HOLD: 0, SELL: -1, STRONG_SELL: -2
};

/** the reverse: a stored integer back to a rating */
export function ratingFromScore(score: number): Rating | null {
    return RATINGS.find((r) => RATING_SCORES[r] === score) ?? null;
}

export const isBullish = (r: Rating) => RATING_SCORES[r] > 0;   // Buy or Strong Buy
export const isBearish = (r: Rating) => RATING_SCORES[r] < 0;   // Sell or Strong Sell

export interface RecommendationItemDTO {
    symbol: string;
    name: string;
    rating: RatingValue;
    price: number | null;
    dayChangePct: number | null;
    targetPrice: number | null;
    note: string | null;
}

export interface RecommendationListDTO extends Omit<RecommendationListMetadata, 'symbols'> {
    ownerId: string;
    ownerAvatarUrl: string | null;
    isMine: boolean;
    likedByMe: boolean;
    items: RecommendationItemDTO[];
}

// editing lists

export interface ListItemInput {
    symbol: string;
    rating: RatingValue;
    targetPrice: number | null;
    note: string | null;
}

export interface ListSaveRequest {
    description: string;
    items: ListItemInput[];
    publish: boolean;
}

export interface NewListRequest {
    symbol?: string;
    rating?: RatingValue;
}

export interface AddItemRequest {
    symbol: string;
    rating: RatingValue;
}

/** every error the server sends has this body */
export interface ErrorBody {
    error: string;
    fields?: Record<string, string>;
}

// markets 

export const STOCK_SORTS = ['symbol_asc', 'symbol_desc', 'name_asc', 'name_desc', 'price_desc', 'price_asc', 'change_desc', 'change_asc', 'volume_desc', 'volume_asc'] as const;

export type StockSort = (typeof STOCK_SORTS)[number];
export const INDEX_CODES = ['SP500', 'DOW30', 'NASDAQ'] as const;
export type IndexCode = (typeof INDEX_CODES)[number];

// rows for each stock
export interface StockSummary {
    symbol: string;
    name: string;
    type: 'stock' | 'etf';
    sector: string | null;
    price: number | null;
    dayChangePct: number | null;
    stockVolume: number | null;
}

export interface StockPage {
    items: StockSummary[];
    total: number;
    page: number;
    pageSize: number;
}

// market overview 

export interface IndexCard {
    code: IndexCode;
    name: string;
    dayChangePct: number | null;
    up: number;
    down: number;
    members: number;
}

export interface SectorRow {
    sector: string;
    members: number;
    dayChangePct: number | null;
}

export interface MoverRow {
    symbol: string;
    name: string;
    price: number | null;
    dayChangePct: number | null;
}

export interface MarketOverview {
    asOf: string | null;
    indexes: IndexCard[];
    sectors: SectorRow[];
    gainers: MoverRow[];
    losers: MoverRow[];
    mostActive: MoverRow[];
}

// trending
export interface TrendingRow {
    rank: number;
    symbol: string;
    score: number;
    investors: number;
    bullish: number;
    bearish: number;
    price: number | null;
    dayChangePct: number | null;
}

export interface TrendingResponse {
    asOf: string | null;
    items: TrendingRow[];
}

// investors
export interface InvestorRow {
    id: string;
    userName: string;
    avatarUrl: string | null;
    rank: number;
    totalReturn: number | null; 
    publishedLists: number;
}

export interface InvestorSearchResult {
    items: InvestorRow[];
    total: number;
    page: number;
    pageSize: number;
    viewerRank?: number | null;
}

// investor sorting
export const INVESTOR_SORTS = [
    'return_desc',
    'return_asc',
    'lists_desc',
    'lists_asc',
    'name_asc',
    'name_desc'
] as const;

export type InvestorSort = (typeof INVESTOR_SORTS)[number];

// Investor
export type Holding = Position;

export interface InvestorProfile {
    id: string;
    userName: string;
    avatarUrl: string | null;
    rank: number;
    isPrivate: boolean;
    totalReturn: number | null;
    equity: number | null;
    holdings: Holding[] | null;
    publishedLists: number;
}

// Trade + Portfolio
export interface TradeRequest { symbol: string; side: 'buy' | 'sell'; shares: number; }

export interface TradeRecord {
    id: string; executedAt: string; priceDate: string;
    side: 'buy' | 'sell'; symbol: string; shares: number; price: number; total: number;
}

export interface TradePage { items: TradeRecord[]; total: number; page: number; pageSize: number; }

export interface Position {
    symbol: string; name: string; shares: number; avgCost: number;
    price: number | null; dayChangePct: number | null; value: number | null; gainPct: number | null;
}

export interface Portfolio {
    asOf: string | null; startingCash: number; cash: number;
    holdingsValue: number; equity: number; totalReturn: number; positions: Position[];
}

export interface TradeResult { trade: TradeRecord; portfolio: Portfolio; }

// comments 
export type CommentSort = 'newest' | 'liked';

export interface ReplyDTO {
    id: string;
    author: UserSummary;
    body: string;
    createdAt: string;
    editedAt: string | null;
    likeCount: number;
    likedByMe: boolean;
}

export interface CommentDTO extends ReplyDTO {
    replies: ReplyDTO[];
}

export interface CommentPage {
    items: CommentDTO[];
    total: number;
    page: number;
    pageSize: number;
}

export interface LikeState {
    liked: boolean;
    likeCount: number;
}


// stock page
export interface StockStats {
    open?: number | null;
    dayHigh?: number | null;
    dayLow?: number | null;
    volume?: number | null;
    week52High?: number | null;
    week52Low?: number | null;
    avgVolume?: number | null;
    marketCap?: number | null;
    peRatio?: number | null;
}

export interface StockReturns {
    w1?: number | null;
    m1?: number | null;
    m3?: number | null;
    m6?: number | null;
    y1?: number | null;
}

export interface Fundamentals {
    fiscalYear: number;
    revenue?: number | null;
    netIncome?: number | null;
    epsDiluted?: number | null;
    totalAssets?: number | null;
    totalLiabilities?: number | null;
    equity?: number | null;
}

export interface RatingSummary {
    total: number;
    counts: Record<Rating, number>;
    averageTarget: number | null;
}

export interface StockDetail {
    symbol: string;
    name: string;
    exchange: string;
    type: 'stock' | 'etf';
    sector: string | null;
    indexes: IndexCode[];
    asOf: string | null;
    price: number | null;
    change: number | null;
    dayChangePct: number | null;
    stats: StockStats;
    returns: StockReturns;
    fundamentals: Fundamentals | null;
    ratings: RatingSummary;
    commentCount: number;
}

export interface ListSummary {
    id: string;
    owner: UserSummary;
    publishedAt: string | null;
    updatedAt: string;
    description: string;
    firstSymbols: string[];
    stockCount: number;
    likeCount: number;
    commentCount: number;
}

export interface ListSearchResult {
    items: ListSummary[];
    total: number;
    page: number;
    pageSize: number;
}

export interface DraftSummary {
    id: string;
    updatedAt: string;
    stockCount: number;
    containsSymbol: boolean;
}

export interface SaveListItem {
    symbol: string;
    rating: Rating;
    targetPrice: number | null;
    note: string | null;
}
 
export interface SaveListRequest {
    description: string;
    items: SaveListItem[];
    publish: boolean;
}