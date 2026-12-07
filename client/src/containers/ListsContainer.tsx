import { useEffect, useState, type SyntheticEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { RecommendationListPage } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { useModals } from '@/context/ModalContext';
import { useSession } from '@/context/SessionContext';
import { FIELD_CONTROL } from '@/components/forms/Form';
import PageButton from '@/components/common/PageButton';
import ListCard from '@/components/lists/ListCard';
import Panel from '@/components/common/Panel';

const SORTS: Array<[value: string, label: string]> = [
    ['date_desc', 'Date (New-Old)'],
    ['date_asc', 'Date (Old-New)'],
    ['likes_desc', 'Likes (Hi-Lo)'],
    ['likes_asc', 'Likes (Lo-Hi)'],
    ['comments_desc', 'Comments (Hi-Lo)'],
    ['comments_asc', 'Comments (Lo-Hi)'],
    ['owner_asc', 'User name (A-Z)'],
    ['owner_desc', 'User name (Z-A)'],
    ['stocks_desc', 'Number of stocks (Hi-Lo)'],
    ['stocks_asc', 'Number of stocks (Lo-Hi)']
];

export default function ListsContainer() {
    const { user } = useSession();
    const { openEditListModal, inform } = useModals();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const [owner, setOwner] = useState(params.get('owner') ?? '');
    const [symbol, setSymbol] = useState(params.get('symbol') ?? '');
    const [result, setResult] = useState<RecommendationListPage | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);
    const [version, setVersion] = useState(0);
    const sort = params.get('sort') ?? 'date_desc';
    const hasCriteria = params.has('owner') || params.has('symbol');
    const query = params.toString();
    const userId = user?.id ?? null;

    useEffect(() => {
        let current = true;
        setProblem(null);
        api.getRecommendationLists(query).then((page) => { if (current) setResult(page); }).catch((error: unknown) => {
            if (current) setProblem(error instanceof Error ? error.message : 'The lists could not be loaded.');
        });
        return () => { current = false; };
    }, [query, userId, version]);

    function search(event: SyntheticEvent) {
        event.preventDefault();
        const next = new URLSearchParams();
        if (owner.trim() !== '') next.set('owner', owner.trim());
        if (symbol.trim() !== '') next.set('symbol', symbol.trim().toUpperCase());
        if (sort !== 'date_desc') next.set('sort', sort);
        setParams(next);
    }

    function clear() {
        setOwner('');
        setSymbol('');
        setParams(new URLSearchParams());
    }

    function changeSort(value: string) {
        const next = new URLSearchParams(params);
        next.set('sort', value);
        next.delete('page');
        setParams(next);
    }

    function changePage(page: number) {
        const next = new URLSearchParams(params);
        next.set('page', String(page));
        setParams(next);
    }

    async function createList() {
        if (creating) return;
        setCreating(true);
        try {
            const draft = await api.createDraft();
            setVersion((v) => v + 1);
            openEditListModal({ list: draft, onSaved: () => setVersion((v) => v + 1) });
        } catch (error) {
            inform({ title: 'Could Not Create the List', message: error instanceof Error ? error.message : 'The list could not be created.' });
        } finally {
            setCreating(false);
        }
    }

    const heading = user !== null && !hasCriteria ? 'My Recommendation Lists' : 'Recommendation Lists';
    const control = `${FIELD_CONTROL} w-auto py-1.5 text-[0.9rem]`;
    const input = `${FIELD_CONTROL} min-w-35 flex-1 py-1 text-[0.9rem]`;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="m-0 text-[1.5rem] font-bold">{heading}</h1>
                <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-[0.8rem]">
                        Sort
                        <select id="list-sort" className={control} value={sort} onChange={(event) => changeSort(event.target.value)}>
                            {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </label>
                    {user !== null && (
                        <button id="create-list-button" type="button" onClick={createList} disabled={creating} className="cursor-pointer rounded-control bg-sbu-red px-4 py-2 text-[0.8rem] font-semibold text-sbu-white hover:bg-sbu-red-dark disabled:cursor-default disabled:opacity-60">
                            {creating ? 'Creating' : 'Create List'}
                        </button>
                    )}
                </div>
            </div>

            <Panel>
                <form onSubmit={search} className="flex flex-wrap items-center gap-2">
                    <input id="list-owner-input" aria-label="Owner's user name" placeholder="Owner's user name" value={owner} onChange={(event) => setOwner(event.target.value)} className={input} />
                    <input id="list-symbol-input" aria-label="Contains symbol" placeholder="Contains symbol" value={symbol} onChange={(event) => setSymbol(event.target.value)} className={input} />
                    <button id="list-search-button" type="submit" className="rounded-control bg-sbu-red px-5 py-2 text-[0.8rem] font-semibold text-sbu-white hover:bg-sbu-red-dark">
                        Search
                    </button>
                    <button id="list-clear-button" type="button" onClick={clear} className="rounded-control border border-grey-500 bg-sbu-white px-5 py-2 text-[0.8rem] font-semibold hover:bg-grey-100">
                        Clear
                    </button>
                </form>
            </Panel>

            {problem !== null ? (
                <p role="alert" className="py-8 text-center text-sbu-red-dark">{problem}</p>
            ) : result === null ? (
                <p className="py-8 text-center text-grey-600">Loading lists…</p>
            ) : result.items.length === 0 ? (
                <p id="lists-empty-message" className="py-8 text-center text-grey-600">No recommendation lists found.</p>
            ) : (
                <ul id="list-card-container" aria-label={heading} className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
                    {result.items.map((list) => (
                        <ListCard key={list.id} list={list} onOpen={() => navigate(`/lists/${list.id}`)} />
                    ))}
                </ul>
            )}

            {result !== null && (
                <PageButton page={result.page} pageSize={result.pageSize} total={result.total} onPage={changePage} />
            )}
        </div>
    );
}