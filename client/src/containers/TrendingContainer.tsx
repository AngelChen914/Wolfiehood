
import { useEffect, useState } from 'react';
import type { TrendingResponse } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { shortDate } from '@/lib/format';
import TrendingTable from '@/components/market/TrendingTable';

export default function TrendingContainer() {
    const [data, setData] = useState<TrendingResponse | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let ignore = false;
        api.getTrending() .then((r) => {
            if (!ignore) {
                setData(r);
                setError(null);
            }
            }).catch((e: Error) => {
                if (!ignore) setError(e.message);
        });
        return () => { ignore = true; };
    }, []);

    return (
        <div className="flex flex-col gap-5">
            <div className="flex items-baseline justify-between">
                <h1 className="text-[1.5rem] font-bold">Trending Stocks</h1>
                {data?.asOf && (
                    <span className="text-[0.8rem] text-grey-500">
                        Closing prices for {shortDate(data.asOf)}
                    </span>
                )}
            </div>

            <section aria-label="How the score works" className="rounded-card bg-sbu-white p-5 shadow-card">
                <p className="text-[0.9rem]">
                    How the score works: a stock's score is the sum of every user's current opinion of it, counting Strong Buy as 2, Buy as 1, Hold as 0, Sell as -1 and Strong Sell as -2.
                </p>
            </section>

            <section aria-label="Top 25 Stocks" className="rounded-card bg-sbu-white p-5 shadow-card">
                <h2 className="text-[1rem] font-bold">Top 25 Stocks</h2>
                {error && <p role="alert" className="py-5 text-sbu-red">{error}</p>}
                {!error && data === null && (<p className="py-5 text-grey-500">Loading...</p>)}
                {!error && data !== null && ( <TrendingTable rows={data.items.slice(0, 25)} />)}
            </section>
        </div>
    );
}
