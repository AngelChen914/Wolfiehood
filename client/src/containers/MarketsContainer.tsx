import { useEffect, useState, type SyntheticEvent } from 'react';
import { useSearchParams } from 'react-router';
import type { StockPage } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { FIELD_CONTROL } from '@/components/forms/Form';
import PageButton from '@/components/common/PageButton';
import StocksTable from '@/components/market/StocksTable';


const KEYS = ['query', 'index', 'sector', 'type', 'minPrice', 'maxPrice'] as const;
type Draft = Record<(typeof KEYS)[number], string>;

// options to sort the stocks
const SORTS: [string, string][] = [
    ['symbol_asc', 'Symbol (A-Z)'], ['symbol_desc', 'Symbol (Z-A)'],
    ['name_asc', 'Name (A-Z)'], ['name_desc', 'Name (Z-A)'],
    ['price_desc', 'Price (Hi-Lo)'], ['price_asc', 'Price (Lo-Hi)'],
    ['change_desc', 'Day change (Hi-Lo)'], ['change_asc', 'Day change (Lo-Hi)'],
    ['volume_desc', 'Volume (Hi-Lo)'], ['volume_asc', 'Volume (Lo-Hi)']
];

//creates draft based off filters
const readDraft = (params: URLSearchParams): Draft => Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? ''])) as Draft;

export default function MarketsContainer() {
    const [params, setParams] = useSearchParams();
    const [draft, setDraft] = useState<Draft>(() => readDraft(params));
    const [sectors, setSectors] = useState<string[]>([]);
    const [result, setResult] = useState<StockPage | null>(null);
    const [error, setError] = useState<string | null>(null);
    const sort = params.get('sort') ?? 'symbol_asc';
    const key = params.toString();

    useEffect(() => {
        api.getSectors().then(setSectors).catch(() => {});
    }, []);

    useEffect(() => {
        let ignore = false;
        api.getStocks(key).then((r) => { if (!ignore) { setResult(r); setError(null); } }).catch((e: Error) => { if (!ignore) setError(e.message); });
        return () => { ignore = true; };
    }, [key]);

    function set<K extends keyof Draft>(field: K, value: string) {
        setDraft((d) => ({ ...d, [field]: value }));
    }

    function search(event?: SyntheticEvent) {
        event?.preventDefault();
        const next = new URLSearchParams();
        for (const k of KEYS) if (draft[k].trim() !== '') next.set(k, draft[k].trim());
        if (params.get('sort')) next.set('sort', params.get('sort')!);
        setParams(next);
    }

    function clear() {
        setDraft(readDraft(new URLSearchParams()));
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

    const select = `${FIELD_CONTROL} w-auto py-1.5 text-[0.9rem]`;
    return (
        <section aria-label="Find Stocks" className="rounded-card bg-sbu-white p-5 shadow-card">
            <div className=" flex items-center justify-between">
                <h2 className="m-0 text-[1rem] font-bold">Find Stocks</h2>
                <label className="flex items-center gap-2 text-[0.8rem]">
                    Sort
                    <select aria-label="Sort" className={select} value={sort} onChange={(e) => updateSort(e.target.value)}>
                        {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </label>
            </div>

            <form onSubmit={search} className="flex items-center gap-2 pt-3 pb-3">
                <input placeholder="Symbol or name" value={draft.query}
                       onChange={(e) => set('query', e.target.value)} className={`${FIELD_CONTROL} w-50 py-1 text-[0.9rem]`} />
                <select className={select} value={draft.index} onChange={(e) => set('index', e.target.value)}>
                    <option value="">All indexes</option>
                    <option value="SP500">S&P 500</option>
                    <option value="DOW30">Dow 30</option>
                    <option value="NASDAQ">NASDAQ</option>
                </select>
                <select className={select} value={draft.sector} onChange={(e) => set('sector', e.target.value)}>
                    <option value="">All sectors</option>
                    {sectors.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <select className={select} value={draft.type} onChange={(e) => set('type', e.target.value)}>
                    <option value="">Stocks and ETFs</option>
                    <option value="stock">Stocks</option>
                    <option value="etf">ETFs</option>
                </select>
                <input placeholder="Min $" inputMode="decimal" value={draft.minPrice}
                       onChange={(e) => set('minPrice', e.target.value)} className={`${FIELD_CONTROL} w-25 py-1 text-[0.8rem]`} />
                <input placeholder="Max $" inputMode="decimal" value={draft.maxPrice}
                       onChange={(e) => set('maxPrice', e.target.value)} className={`${FIELD_CONTROL} w-25 py-1 text-[0.8rem]`} />
                <button type="submit" className="rounded-control bg-sbu-red px-5 py-2 text-[0.8rem] font-semibold text-sbu-white hover:bg-sbu-red-dark">
                    Search
                </button>
                <button type="button" onClick={clear} className="rounded-control border border-grey-500 bg-sbu-white px-5 py-2 text-[0.8rem] font-semibold hover:bg-grey-100">
                    Clear
                </button>
            </form>

            {error && <p role="alert" className="py-5 text-sbu-red">{error}</p>}
            {result && !error && (
                <>
                    <StocksTable rows={result.items} />
                    <PageButton page={result.page} pageSize={result.pageSize} total={result.total} onPage={updatePage} />
                </>
            )}
        </section>
    );
}