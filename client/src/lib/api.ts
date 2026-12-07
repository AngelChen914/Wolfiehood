/**
 * api.ts
 *
 * FACADE: the one door between the client and the server. The rest of the
 * application calls api.getList(id) and gets a ListDTO back. It never sees a
 * URL, an HTTP method, a status code, JSON parsing, a cookie or fetch itself.
 * If the API changes, this is the one file that changes with it.
 *
 * The return types come from the shared workspace, the same types the server's
 * DTO functions promise to produce.
 *
 * Vite forwards every /api request to the Express server (see vite.config.ts),
 * so these relative URLs work unchanged, and the browser sends the login
 * cookie along with each one by itself.
 */
import type { ErrorBody, StockPage, UserDTO, MarketOverview, TrendingResponse, InvestorRow, InvestorSearchResult, RecommendationListDTO, RecommendationListPage, Portfolio, TradeRecord, TradePage, TradeRequest, TradeResult, ListSearchResult, InvestorProfile, DraftSummary, ListSummary, LikeState, CommentDTO, CommentPage, CommentSort, Rating, ReplyDTO, StockDetail, Holding, SaveListRequest, } from '@wolfie-lists/shared';

/** thrown for anything that goes wrong talking to the server */
export class ApiError extends Error {
    constructor(message: string, public status: number | null = null, public fields: Record<string, string> = {}) {
        super(message);
        this.name = 'ApiError';
    }
}

/**
 * Called when the server says the login has run out (a 401 from anything but
 * the login form itself). SessionContext sets it to send the user to log in.
 */
let onUnauthorized: () => void = () => {};

export function setUnauthorizedHandler(handler: () => void) {
    onUnauthorized = handler;
}

/**
 * Requests go out one at a time, in the order they were made. Without this,
 * two quick edits send two PUTs that can arrive in either order, and the older
 * list could be the one saved. It also means opening a list always waits for
 * the last save of it to land.
 */
let queue: Promise<unknown> = Promise.resolve();

function request<T>(method: string, url: string, body?: unknown): Promise<T> {
    const result = queue.then(() => send<T>(method, url, body));
    // the next request waits for this one whether it worked or not
    queue = result.catch(() => {});
    return result;
}

async function send<T>(method: string, url: string, body?: unknown): Promise<T> {
    // FormData (a file upload) goes as it is, and fetch sets its own Content-Type
    const isForm = body instanceof FormData;
    let response: Response;
    try {
        response = await fetch(url, {
            method,
            headers: body === undefined || isForm ? {} : { 'Content-Type': 'application/json' },
            body: body === undefined ? undefined : isForm ? body : JSON.stringify(body)
        });
    } catch {
        // fetch only rejects when no answer came back at all
        throw new ApiError('The Wolfie Lists server could not be reached. Is it running?');
    }

    if (response.status === 204) return null as T;

    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
        if (response.status === 401 && !url.startsWith('/api/auth/')) onUnauthorized();
        const body = data as ErrorBody | null;
        const message = body?.error ?? `The server answered ${response.status}.`;
        throw new ApiError(message, response.status, body?.fields);
    }
    return data as T;
}

// ----- accounts -----

export function register(details: { email: string; userName: string; password: string; avatar: File | null; }): Promise<UserDTO> {
    const form = new FormData();
    form.append('email', details.email);
    form.append('userName', details.userName);
    form.append('password', details.password);
    if (details.avatar !== null) form.append('avatar', details.avatar);
    return request<UserDTO>('POST', '/api/auth/register', form);
}

export const login = (email: string, password: string) =>
    request<UserDTO>('POST', '/api/auth/login', { email, password });

export const logout = () => request<null>('POST', '/api/auth/logout');

export const getMe = () => request<UserDTO>('GET', '/api/users/me');

export function updateUser(details: { userName: string; sharePortfolio: boolean; avatar: File | null; currentPassword?: string; newPassword?: string; }): Promise<UserDTO> {
    const form = new FormData();
    form.append('userName', details.userName);
    form.append('sharePortfolio', String(details.sharePortfolio));
    if (details.avatar !== null) form.append('avatar', details.avatar);
    if (details.newPassword !== undefined) {
        form.append('currentPassword', details.currentPassword ?? '');
        form.append('newPassword', details.newPassword);
    }
    return request<UserDTO>('PATCH', '/api/users/me', form);
}

// recommendation lists

export const getRecommendationLists = (queryString: string) => request<RecommendationListPage>('GET', `/api/lists?${queryString}`);
export const getRecommendationList = (id: string) => request<RecommendationListDTO>('GET', `/api/lists/${id}`);

// markets

export const getStocks = (queryString: string) => request<StockPage>('GET', `/api/stocks?${queryString}`);
export const getSectors = () => request <string[]>('GET','/api/sectors');
export const getOverview = () => request<MarketOverview>('GET', '/api/overview');

// trending
export const getTrending = () => request<TrendingResponse>('GET', '/api/trending');

// investors
export const getInvestors = (queryString: string) => request<InvestorSearchResult>('GET', `/api/investors?${queryString}`);

// portfolio and trading
export const getPortfolio = () => request<Portfolio>('GET', '/api/portfolio');
export const getTrades = (page: number) => request<TradePage>('GET', `/api/portfolio/trades?page=${page}`);
export const placeTrade = (trade: TradeRequest) => request<TradeResult>('POST', '/api/trades', trade);
export const resetPortfolio = () => request<Portfolio>('POST', '/api/portfolio/reset');

// investor 
export const getInvestor = (id: string) => request<InvestorProfile>('GET', `/api/investors/${encodeURIComponent(id)}`);

// stock page
export const getStock = (symbol: string) => request<StockDetail>('GET', `/api/stocks/${encodeURIComponent(symbol)}`);
export const searchLists = (queryString: string) => request<ListSearchResult>('GET', `/api/lists?${queryString}`);


//  comments
export type CommentTarget = { kind: 'stock'; symbol: string } | { kind: 'list'; listId: string };

const commentsUrl = (t: CommentTarget) => t.kind === 'stock' ? `/api/stocks/${encodeURIComponent(t.symbol)}/comments` : `/api/lists/${t.listId}/comments`;

export const getComments = (target: CommentTarget, sort: CommentSort, page: number) => request<CommentPage>('GET', `${commentsUrl(target)}?sort=${sort}&page=${page}`);
export const postComment = (target: CommentTarget, body: string) => request<CommentDTO>('POST', commentsUrl(target), { body });
export const replyToComment = (id: string, body: string) => request<ReplyDTO>('POST', `/api/comments/${id}/replies`, { body });
export const editComment = (id: string, body: string) => request<ReplyDTO>('PATCH', `/api/comments/${id}`, { body });
export const deleteComment = (id: string) => request<null>('DELETE', `/api/comments/${id}`);
export const likeComment = (id: string) => request<LikeState>('PUT', `/api/comments/${id}/like`);
export const unlikeComment = (id: string) => request<LikeState>('DELETE', `/api/comments/${id}/like`);

export const listUserDrafts = (symbol?: string) => request<DraftSummary[]>('GET', `/api/users/self/drafts${symbol ? `?symbol=${encodeURIComponent(symbol)}` : ''}`);

export const createDraft = (symbol?: string, rating?: Rating) => request<RecommendationListDTO>('POST', '/api/lists', symbol !== undefined ? { symbol, rating } : {});
export const addListItem = (listId: string, symbol: string, rating: Rating) => request<RecommendationListDTO>('POST', `/api/lists/${listId}/items`, { symbol, rating });
export const saveRecommendationList = (id: string, body: SaveListRequest) => request<RecommendationListDTO>('PUT', `/api/lists/${id}`, body);
export const likeRecommendationList = (id: string) => request<LikeState>('PUT', `/api/lists/${id}/like`);
export const unlikeRecommendationList = (id: string) => request<LikeState>('DELETE', `/api/lists/${id}/like`);
export const deleteRecommendationList = (id: string) => request<null>('DELETE', `/api/lists/${id}`);
export const duplicateRecommendationList = (id: string) => request<{ id: string }>('POST', `/api/lists/${id}/duplicate`);