import { useEffect, useState, type KeyboardEvent } from 'react';
import { MAX_LIST_DESCRIPTION, MAX_NOTE_LENGTH, RATINGS, RATING_LABELS, type Rating, type StockSummary } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { money } from '@/lib/format';
import { useModals, type EditListModalRequest } from '@/context/ModalContext';
import { hasStock, moveItem, parseTarget, requestAddItem, requestDeleteItem, setDescription, setNote, setRating, setTarget, toEditorState, toSaveRequest, type EditorItem, type EditorState } from '@/components/lists/ListEditor'
import { useUndoRedo } from '@/hooks/useUndoRedo';
import { useUndoRedoShortcuts } from '@/hooks/useUndoRedoShortcuts';
import Modal from './Modal';

type Change = (updater: (current: EditorState) => EditorState) => void;

const FIELD = 'rounded-control border border-grey-300 bg-sbu-white px-3 py-2 text-[0.9rem]';
const SMALL = 'h-8 w-8 cursor-pointer rounded-control border border-grey-300 bg-sbu-white text-[0.9rem] hover:bg-grey-200 disabled:cursor-default disabled:opacity-40';

const finishOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur();
};

function ItemRow({ item, index, last, change }: { item: EditorItem; index: number; last: boolean; change: Change }) {
    const badTarget = parseTarget(item.target) === undefined;
    return (
        <li className="grid grid-cols-[5rem_9.5rem_7.5rem_1fr_auto] items-center gap-2 rounded-card bg-grey-100 px-3 py-2">
            <span className="font-bold" title={item.name}>{item.symbol}</span>
            <select aria-label={`Rating for ${item.symbol}`} value={item.rating} className={FIELD} onChange={(e) => change((s) => setRating(s, item.symbol, e.target.value as Rating))}>
                {RATINGS.map((r) => <option key={r} value={r}>{RATING_LABELS[r]}</option>)}
            </select>
            <input key={`target:${item.symbol}:${item.target}`} aria-label={`Target price for ${item.symbol}`}
                   inputMode="decimal" placeholder="Target $" defaultValue={item.target} aria-invalid={badTarget}
                   onKeyDown={finishOnEnter}
                   onBlur={(e) => { if (e.target.value !== item.target) change((s) => setTarget(s, item.symbol, e.target.value)); }}
                   className={`${FIELD} ${badTarget ? 'border-sbu-red' : ''}`} />
            <input key={`note:${item.symbol}:${item.note}`} aria-label={`Note for ${item.symbol}`}
                   placeholder="Why?" maxLength={MAX_NOTE_LENGTH} defaultValue={item.note}
                   onKeyDown={finishOnEnter}
                   onBlur={(e) => { if (e.target.value !== item.note) change((s) => setNote(s, item.symbol, e.target.value)); }}
                   className={FIELD} />
            <span className="flex gap-1">
                <button type="button" className={SMALL} aria-label={`Move ${item.symbol} up`} disabled={index === 0} onClick={() => change((s) => moveItem(s, index, index - 1))}>↑</button>
                <button type="button" className={SMALL} aria-label={`Move ${item.symbol} down`} disabled={last} onClick={() => change((s) => moveItem(s, index, index + 1))}>↓</button>
                <button type="button" className={SMALL} aria-label={`Remove ${item.symbol}`} onClick={() => change((s) => requestDeleteItem(s, item.symbol))}>✕</button>
            </span>
        </li>
    );
}

export default function EditListModal() {
    const { editListModal } = useModals();
    if (editListModal === null) return null;
    return <EditListForm key={editListModal.list.id} request={editListModal} />;
}

function EditListForm({ request }: { request: EditListModalRequest }) {
    const { list, onSaved } = request;
    const { closeEditListModal, inform } = useModals();
    const [initial] = useState(() => toEditorState(list));
    const { present: s, set, undo, redo, canUndo, canRedo } = useUndoRedo<EditorState>(initial);
    useUndoRedoShortcuts(undo, redo, 'editList');
    const [search, setSearch] = useState('');
    const [results, setResults] = useState<StockSummary[]>([]);
    const [searchError, setSearchError] = useState<string | null>(null);
    const [pending, setPending] = useState<'save' | 'publish' | null>(null);
    
    useEffect(() => {
        const q = search.trim();
        if (q === '') { setResults([]); return; }
        let ignore = false;
        const timer = setTimeout(() => {
            api.getStocks(`query=${encodeURIComponent(q)}&pageSize=8&sort=symbol_asc`).then((r) => { if (!ignore) { setResults(r.items); setSearchError(null); } }).catch((e: Error) => { if (!ignore) setSearchError(e.message); });
        }, 250);
        return () => { ignore = true; clearTimeout(timer); };
    }, [search]);

    function addStock(stock: StockSummary) {
        if (hasStock(s, stock.symbol)) {
            inform({ title: 'Already in This List', message: `${stock.symbol} is already in this list. A stock can appear only once.` });
            return;
        }
        if (requestAddItem(s, stock.symbol, stock.name, 'HOLD') === s) {
            inform({ title: 'The List Is Full', message: 'A list can hold at most 100 stocks.' });
            return;
        }
        set((current) => requestAddItem(current, stock.symbol, stock.name, 'HOLD'));
        setSearch('');
    }

    async function save(publish: boolean) {
        const built = toSaveRequest(s, publish);
        if ('error' in built) {
            inform({ title: 'Could Not Save the List', message: built.error });
            return;
        }
        setPending(publish ? 'publish' : 'save');
        try {
            const saved = await api.saveRecommendationList(list.id, built.request);
            closeEditListModal();
            onSaved(saved);
        } catch (e) {
            setPending(null);
            inform({
                title: publish ? 'Could Not Publish the List' : 'Could Not Save the List',
                message: e instanceof Error ? e.message : 'The list could not be saved.'
            });
        }
    }

    const busy = pending !== null;

    return (
        <Modal name="editList" id="edit-list-modal" wide onCancel={closeEditListModal} >
            <Modal.Header>Edit List</Modal.Header>
            <Modal.Body scroll>
                <div className="flex flex-col gap-1">
                    <label htmlFor="list-description" className="text-[0.9rem] font-bold">Description</label>
                    <textarea key={`description:${s.description}`} id="list-description" rows={2}
                              maxLength={MAX_LIST_DESCRIPTION} defaultValue={s.description}
                              placeholder="Optional: what is your thinking on these stocks?"
                              onBlur={(e) => { if (e.target.value !== s.description) set((current) => setDescription(current, e.target.value)); }}
                              className={`${FIELD} resize-y`} />
                </div>
                <div className="flex flex-col gap-1">
                    <label htmlFor="stock-search" className="text-[0.9rem] font-bold">Add a stock</label>
                    <input id="stock-search" type="text" autoComplete="off" value={search}
                           placeholder="Search by symbol or name"
                           onChange={(e) => setSearch(e.target.value)} className={FIELD} />
                    {searchError && <p role="alert" className="m-0 text-[0.8rem] text-sbu-red">{searchError}</p>}
                    {results.length > 0 && (
                        <ul className="m-0 max-h-48 list-none overflow-y-auto rounded-control border border-grey-300 p-0">
                            {results.map((stock) => (
                                <li key={stock.symbol} className="border-b border-grey-100 last:border-b-0">
                                    <button type="button" onClick={() => addStock(stock)}
                                            className="flex w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent px-3 py-1.5 text-left text-[0.85rem] hover:bg-grey-100">
                                        <span><strong>{stock.symbol}</strong> {stock.name}</span>
                                        <span className="text-grey-500">{hasStock(s, stock.symbol) ? 'In list' : money(stock.price)}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                {s.items.length === 0 ? (
                    <p className="m-0 py-4 text-center text-grey-500">No stocks yet. Search above to add the first one.</p>
                ) : (
                    <ul className="m-0 flex list-none flex-col gap-2 p-0">
                        {s.items.map((item, index) => (
                            <ItemRow key={item.symbol} item={item} index={index} last={index === s.items.length - 1} change={set} />
                        ))}
                    </ul>
                )}
            </Modal.Body>
            <Modal.Footer>
                <div className="flex gap-2">
                    <Modal.Button id="edit-list-undo-button" variant="secondary" disabled={!canUndo || busy} onClick={undo}>Undo</Modal.Button>
                    <Modal.Button id="edit-list-redo-button" variant="secondary" disabled={!canRedo || busy} onClick={redo}>Redo</Modal.Button>
                </div>
                <div className="ml-auto flex gap-2">
                    <Modal.Button id="edit-list-cancel-button" variant="secondary" disabled={busy} onClick={closeEditListModal}>Cancel</Modal.Button>
                    <Modal.Button id="edit-list-save-button" variant="secondary" disabled={busy} onClick={() => save(false)}>
                        {pending === 'save' ? 'Saving' : 'Save Draft'}
                    </Modal.Button>
                    <Modal.Button id="edit-list-publish-button" variant="primary" disabled={busy || s.items.length === 0} title={s.items.length === 0 ? 'Add at least one stock to publish' : undefined} onClick={() => save(true)}>
                        {pending === 'publish' ? 'Publishing' : 'Publish'}
                    </Modal.Button>
                </div>
            </Modal.Footer>
        </Modal>
    );
}