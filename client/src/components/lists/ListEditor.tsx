import { MAX_LIST_DESCRIPTION, MAX_LIST_ITEMS, MAX_NOTE_LENGTH, ratingFromScore, type Rating, type RatingValue, type RecommendationListDTO, type SaveListRequest } from '@wolfie-lists/shared';

export interface EditorItem {
    symbol: string;
    name: string;
    rating: Rating;
    target: string;
    note: string;
}

export interface EditorState {
    description: string;
    items: EditorItem[];
}

const asRating = (rating: Rating | RatingValue): Rating => typeof rating === 'number' ? ratingFromScore(rating) ?? 'HOLD' : rating;

export function toEditorState(list: RecommendationListDTO): EditorState {
    return {
        description: list.description,
        items: list.items.map((item) => ({
            symbol: item.symbol,
            name: item.name,
            rating: asRating(item.rating),
            target: item.targetPrice === null ? '' : String(item.targetPrice),
            note: item.note ?? ''
        }))
    };
}

const changeItem = (s: EditorState, symbol: string, change: Partial<EditorItem>): EditorState => ({
    ...s,
    items: s.items.map((item) => (item.symbol === symbol ? { ...item, ...change } : item))
});

export const hasStock = (s: EditorState, symbol: string) => s.items.some((item) => item.symbol === symbol);

export function requestAddItem(s: EditorState, symbol: string, name: string, rating: Rating): EditorState {
    if (hasStock(s, symbol) || s.items.length >= MAX_LIST_ITEMS) return s;
    return { ...s, items: [...s.items, { symbol, name, rating, target: '', note: '' }] };
}

export const requestDeleteItem = (s: EditorState, symbol: string): EditorState => ({ ...s, items: s.items.filter((item) => item.symbol !== symbol) });

export function moveItem(s: EditorState, from: number, to: number): EditorState {
    if (from === to || from < 0 || to < 0 || from >= s.items.length || to >= s.items.length) return s;
    const items = [...s.items];
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    return { ...s, items };
}

export const setRating = (s: EditorState, symbol: string, rating: Rating) => changeItem(s, symbol, { rating });
export const setTarget = (s: EditorState, symbol: string, target: string) => changeItem(s, symbol, { target });
export const setNote = (s: EditorState, symbol: string, note: string) => changeItem(s, symbol, { note });
export const setDescription = (s: EditorState, description: string): EditorState => ({ ...s, description });

export function parseTarget(text: string): number | null | undefined {
    const cleaned = text.replace(/[$,\s]/g, '');
    if (cleaned === '') return null;
    const value = Number(cleaned);
    return Number.isFinite(value) && value > 0 ? value : undefined;
}

export function toSaveRequest(s: EditorState, publish: boolean): { request: SaveListRequest } | { error: string } {
    if (s.description.length > MAX_LIST_DESCRIPTION) {
        return { error: `The description can be at most ${MAX_LIST_DESCRIPTION} characters.` };
    }
    if (publish && s.items.length === 0) {
        return { error: 'A list with no stocks cannot be published.' };
    }

    const items: SaveListRequest['items'] = [];
    for (const item of s.items) {
        const targetPrice = parseTarget(item.target);
        if (targetPrice === undefined) return { error: `${item.symbol}: the target price must be a number above 0.` };
        if (item.note.length > MAX_NOTE_LENGTH) return { error: `${item.symbol}: the note can be at most ${MAX_NOTE_LENGTH} characters.` };
        items.push({ symbol: item.symbol, rating: item.rating, targetPrice, note: item.note.trim() === '' ? null : item.note.trim() });
    }

    return { request: { description: s.description.trim(), items, publish } };
}