import { useEffect, useState } from 'react';
import { RATINGS, RATING_LABELS, type DraftSummary, type Rating } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import Dialog from '@/components/Dialog';
import Form, { FIELD_CONTROL } from '@/components/Form';

export default function AddToListModal({ symbol, onClose, onDone }: {
    symbol: string;
    onClose: () => void;
    onDone: (listId: string) => void;
}) {
    const [drafts, setDrafts] = useState<DraftSummary[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [choice, setChoice] = useState('new');
    const [rating, setRating] = useState<Rating>('BUY');

    useEffect(() => {
        let ignore = false;
        api.listUserDrafts(symbol).then((d) => { if (!ignore) { setDrafts(d); if (d.length > 0) setChoice(d[0].id); } }).catch((e: Error) => { if (!ignore) setLoadError(e.message); });
        return () => { ignore = true; };
    }, [symbol]);

    const selected = drafts?.find((d) => d.id === choice);
    const problem = selected?.containsSymbol ? `That draft already contains ${symbol}.` : null;

    async function add() {
        if (problem !== null) return;
        const list = choice === 'new' ? await api.createDraft(symbol, rating) : await api.addListItem(choice, symbol, rating);
        onDone(list.id);
    }

    const when = (timestamp: string) => new Date(timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

    return (
        <Dialog title={`Add ${symbol} to a list`} onClose={onClose}>
            {loadError && <p role="alert" className="m-0 text-sbu-red">{loadError}</p>}
            {!loadError && drafts === null && <p className="m-0 text-grey-500">Loading your drafts</p>}
            {drafts !== null && (
                <Form id="add-to-list-form" onSubmit={add}>
                    <Form.Error />
                    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                        <legend className="mb-1 text-[0.8rem] font-semibold">Draft</legend>
                        {drafts.map((d) => (
                            <label key={d.id} className="flex items-center gap-2 text-[0.85rem]">
                                <input type="radio" name="draft" checked={choice === d.id} onChange={() => setChoice(d.id)} />
                                Saved {when(d.updatedAt)}, {d.stockCount} stock{d.stockCount === 1 ? '' : 's'}
                                {d.containsSymbol && <span className="text-grey-500"> (already has {symbol})</span>}
                            </label>
                        ))}
                        <label className="flex items-center gap-2 text-[0.85rem]">
                            <input type="radio" name="draft" checked={choice === 'new'} onChange={() => setChoice('new')} />
                            A new draft
                        </label>
                    </fieldset>
                    <label className="flex flex-col gap-1 text-[0.8rem] font-semibold">
                        Rating
                        <select value={rating} onChange={(e) => setRating(e.target.value as Rating)} className={FIELD_CONTROL}>
                            {RATINGS.map((r) => <option key={r} value={r}>{RATING_LABELS[r]}</option>)}
                        </select>
                    </label>
                    {problem && <p role="alert" className="m-0 text-[0.8rem] text-sbu-red">{problem}</p>}
                    <Form.Submit pendingLabel="Adding" disabled={problem !== null}>Add to List</Form.Submit>
                </Form>
            )}
            <button type="button" onClick={onClose} className="rounded-control border border-grey-500 bg-sbu-white px-5 py-2 text-[0.85rem] font-semibold hover:bg-grey-100">
                Cancel
            </button>
        </Dialog>
    );
}