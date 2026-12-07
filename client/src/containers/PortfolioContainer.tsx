import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Portfolio, Position, TradePage } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { money, shortDate } from '@/lib/format';
import SummaryCards from '@/components/portfolio/SummaryCards';
import PositionsTable from '@/components/portfolio/PositionsTable';
import TradeHistory from '@/components/portfolio/TradeHistoryCard';
import { useModals } from '@/context/ModalContext';

export default function PortfolioContainer() {
    const { openTradeModal, askConfirm, inform } = useModals();
    const [params, setParams] = useSearchParams();
    const page = Math.max(1, Number(params.get('page')) || 1);
    const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
    const [trades, setTrades] = useState<TradePage | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [version, setVersion] = useState(0);

    useEffect(() => {
        let ignore = false;
        api.getPortfolio().then((r) => { if (!ignore) { setPortfolio(r); setError(null); } }).catch((e: Error) => { if (!ignore) setError(e.message); });
        return () => { ignore = true; };
    }, [version]);

    useEffect(() => {
        let ignore = false;
        api.getTrades(page).then((r) => { if (!ignore) setTrades(r); }).catch((e: Error) => { if (!ignore) setError(e.message); });
        return () => { ignore = true; };
    }, [page, version]);

    function goToPage(value: number) {
        const next = new URLSearchParams(params);
        if (value <= 1) next.delete('page'); else next.set('page', String(value));
        setParams(next);
    }

    function changed(fresh: Portfolio) {
        setPortfolio(fresh);
        goToPage(1);
        setVersion((v) => v + 1);
    }

    function requestSell(position: Position, cash: number) {
        openTradeModal({
            symbol: position.symbol, name: position.name, price: position.price,
            cash, held: position.shares, initialSide: 'sell',
            onDone: (result) => changed(result.portfolio)
        });
    }

    function requestReset(startingCash: number) {
        askConfirm({
            title: 'Start Over?',
            message: `This erases all of your positions and trades and puts your cash back to ${money(startingCash)}.`,
            acceptLabel: 'Start Over',
            onAccept: () => {api.resetPortfolio().then(changed).catch((e: Error) => inform({ title: 'Could Not Start Over', message: e.message }));}
        });
    }

    if (error) return <p role="alert" className="text-sbu-red">{error}</p>;
    if (portfolio === null || trades === null) return <p className="text-grey-500">Loading...</p>;

    return (
        <div className="flex flex-col gap-4">
            <title>Portfolio · Wolfiehood</title>

            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h1 className="m-0 text-[1.5rem] font-bold">My Portfolio</h1>
                <span className="text-[0.8rem] text-grey-500">
                    {portfolio.asOf ? `Simulated money, valued at the close on ${shortDate(portfolio.asOf)}. ` : 'No prices have been imported yet. '}
                    <button type="button" onClick={() => requestReset(portfolio.startingCash)} className="border-0 bg-transparent p-0 text-[0.8rem] text-sbu-red underline">
                        Start over
                    </button>
                </span>
            </div>

            <SummaryCards portfolio={portfolio} />
            <PositionsTable positions={portfolio.positions} onSell={(position) => requestSell(position, portfolio.cash)} />
            <TradeHistory trades={trades} onPage={goToPage} />
        </div>
    );
}