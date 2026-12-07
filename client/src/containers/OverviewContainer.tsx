//  loads the market overview that's above find stocks on the market page
import { useEffect, useState } from 'react';
import type { MarketOverview } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import OverviewView from '@/components/market/OverviewView';

export default function OverviewContainer() {
    const [overview, setOverview] = useState<MarketOverview | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let ignore = false;
        api.getOverview()
            .then((data) => { if (!ignore) setOverview(data); })
            .catch((e: Error) => { if (!ignore) setError(e.message); });
        return () => { ignore = true; };
    }, []);

    if (error) return <p role="alert" className="text-sbu-red">{error}</p>;
    if (overview === null) return <p className="text-grey-500">Loading...</p>;
    return <OverviewView overview={overview} />;
}