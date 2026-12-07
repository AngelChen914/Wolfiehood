import { useEffect, useState, type SyntheticEvent } from 'react';
import { useSearchParams } from 'react-router';
import type { InvestorSearchResult } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { useSession } from '@/context/SessionContext';
import { FIELD_CONTROL } from '@/components/forms/Form';
import Panel from '@/components/common/Panel';
import PageButton from '@/components/common/PageButton';
import LeaderboardTable from '@/components/investors/LeaderboardTable';

const SORTS: [string, string][] = [
    ['return_desc', 'Total return (Hi-Lo)'], ['return_asc', 'Total return (Lo-Hi)'],
    ['lists_desc', 'Published lists (Most)'], ['lists_asc', 'Published lists (Fewest)'],
    ['name_asc', 'User name (A-Z)'], ['name_desc', 'User name (Z-A)']
];

export default function InvestorsContainer() {
    const { user } = useSession();
    const [params, setParams] = useSearchParams();
    const [text, setText] = useState(params.get('query') ?? '');
    const [result, setResult] = useState<InvestorSearchResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const sort = params.get('sort') ?? 'return_desc';
    const key = params.toString();

    useEffect(() => {
        let ignore = false;
        api.getInvestors(key)
            .then((r) => { if (!ignore) { setResult(r); setError(null); } })
            .catch((e: Error) => { if (!ignore) setError(e.message); });
        return () => { ignore = true; };
    }, [key]);

    function search(event?: SyntheticEvent) {
        event?.preventDefault();
        const next = new URLSearchParams();
        if (text.trim() !== '') next.set('query', text.trim());
        if (params.get('sort')) next.set('sort', params.get('sort')!);
        setParams(next);
    }

    function clear() {
        setText('');
        setParams(new URLSearchParams());
    }

    function updateSort(value: string) {
        const next = new URLSearchParams(params);
        next.set('sort', value);
        next.delete('page');
        setParams(next);
    }

    function updatePage(value: number) {
        const next = new URLSearchParams(params);
        next.set('page', String(value));
        setParams(next);
    }

    const control = `${FIELD_CONTROL} py-1 text-[0.9rem]`;
    const button = 'rounded-control px-5 py-2 text-[0.8rem] font-semibold';
    const searching = params.get('query') !== null;

    return (
        <div className="flex flex-col gap-4">
            <title>Investors · Wolfiehood</title>
            <div className="flex items-baseline justify-between">
                <h1 className="text-[1.5rem] font-bold">Find Investors</h1>
            </div>
            <Panel>
                <form onSubmit={search} className="flex flex-wrap items-center gap-2">
                    <input aria-label="User name" placeholder="Enter username" value={text} onChange={(e) => setText(e.target.value)} className={`${control} min-w-[14rem] flex-1`} />
                    <button type="submit" className={`${button} bg-sbu-red text-sbu-white hover:bg-sbu-red-dark`}>Search</button>
                    <button type="button" onClick={clear} className={`${button} border border-grey-500 bg-sbu-white hover:bg-grey-100`}>Clear</button>
                    <label className="flex items-center gap-2 text-[0.8rem]">
                        Sort
                        <select aria-label="Sort" className={`${control} w-auto`} value={sort} onChange={(e) => updateSort(e.target.value)}>
                            {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </label>
                </form>
            </Panel>

            {user && result?.viewerRank != null && (
                <Panel>
                    <span className="text-[0.9rem]">
                        Your leaderboard position: <strong>Rank #{result.viewerRank}</strong>
                        {!searching && ` out of ${result.total.toLocaleString()}`}
                    </span>
                </Panel>
            )}

            <Panel title="Investor Leaderboard">
                {error && <p role="alert" className="py-5 text-sbu-red">{error}</p>}
                {!error && result === null && <p className="py-5 text-grey-500">Loading...</p>}
                {!error && result && (
                    <>
                        <LeaderboardTable rows={result.items} />
                        <PageButton page={result.page} pageSize={result.pageSize} total={result.total} onPage={updatePage} />
                    </>
                )}
            </Panel>
        </div>
    );
}