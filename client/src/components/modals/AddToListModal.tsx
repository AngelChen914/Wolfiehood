import { useEffect, useState } from 'react';
import { RATINGS, RATING_LABELS, type DraftSummary, type Rating } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { useModals, type AddToListModalRequest } from '@/context/ModalContext';
import { FIELD_CONTROL } from '@/components/forms/Form';
import Modal from './Modal';

export default function AddToListModal() {
    const { addToListModal } = useModals();
    if (addToListModal === null) return null;
    return <AddToListForm key={addToListModal.symbol} request={addToListModal} />;
}

function AddToListForm({ request }: { request: AddToListModalRequest }) {
    const { closeAddToListModal, inform } = useModals();
    const { symbol, onDone } = request;
    const [drafts, setDrafts] = useState<DraftSummary[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [choice, setChoice] = useState('new');
    const [rating, setRating] = useState<Rating>('BUY');
    const [pending, setPending] = useState(false);

    useEffect(() => {
        let ignore = false;
        api.listUserDrafts(symbol).then((d) => { if (!ignore) { setDrafts(d); if (d.length > 0) setChoice(d[0].id); } }).catch((e: Error) => { if (!ignore) setLoadError(e.message); });
        return () => { ignore = true; };
    }, [symbol]);

    const selected = drafts?.find((d) => d.id === choice);
    const problem = selected?.containsSymbol ? `That draft already contains ${symbol}.` : null;

    async function add() {
        if (problem !== null || pending) return;
        setPending(true);
        try {
            const list = choice === 'new' ? await api.createDraft(symbol, rating) : await api.addListItem(choice, symbol, rating);
            closeAddToListModal();
            onDone(list.id);
        } catch (e) {
            setPending(false);
            inform({ title: 'Could not add stock', message: e instanceof Error ? e.message : 'The stock could not be added' });
        }
    }

    const when = (timestamp: string) => new Date(timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

    return (
        <Modal name="addToList" id="add-to-list-modal" onCancel={closeAddToListModal}>
            <Modal.Header>{`Add ${symbol} to a List`}</Modal.Header>
            <Modal.Body>
                {loadError && <p role="alert" className="m-0 text-sbu-red">{loadError}</p>}
                {!loadError && drafts === null && <p className="m-0 text-grey-500">Loading your drafts</p>}
                {drafts !== null && (
                    <>
                        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                            <legend className="mb-1 text-[0.9rem] font-bold">Draft</legend>
                            {drafts.map((d) => (
                                <label key={d.id} className="flex items-center gap-2 text-[0.9rem]">
                                    <input type="radio" name="draft" checked={choice === d.id} onChange={() => setChoice(d.id)} />
                                    Saved {when(d.updatedAt)}, {d.stockCount} stock{d.stockCount === 1 ? '' : 's'}
                                    {d.containsSymbol && <span className="text-grey-500"> (already has {symbol})</span>}
                                </label>
                            ))}
                            <label className="flex items-center gap-2 text-[0.9rem]">
                                <input type="radio" name="draft" checked={choice === 'new'} onChange={() => setChoice('new')} />
                                A new draft
                            </label>
                        </fieldset>
                        <label className="flex flex-col gap-1 text-[0.9rem] font-bold">
                            Rating
                            <select value={rating} onChange={(e) => setRating(e.target.value as Rating)} className={FIELD_CONTROL}>
                                {RATINGS.map((r) => <option key={r} value={r}>{RATING_LABELS[r]}</option>)}
                            </select>
                        </label>
                        {problem && <p role="alert" className="m-0 text-[0.8rem] text-sbu-red">{problem}</p>}
                    </>
                )}
            </Modal.Body>
            <Modal.Footer>
                <div className="ml-auto flex gap-2">
                    <Modal.Button id="add-to-list-cancel-button" variant="secondary" onClick={closeAddToListModal}>Cancel</Modal.Button>
                    <Modal.Button id="add-to-list-add-button" variant="primary" disabled={drafts === null || problem !== null || pending} onClick={add}>
                        {pending ? 'Adding' : 'Add to List'}
                    </Modal.Button>
                </div>
            </Modal.Footer>
        </Modal>
    );
}