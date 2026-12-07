import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Portfolio, StockDetail } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { useModals } from '@/context/ModalContext';
import { useSession } from '@/context/SessionContext';
import Panel from '@/components/common/Panel';
import StockHeader from '@/components/stock/StockHeader';
import StatsCard from '@/components/stock/StatsCard';
import ReturnsCard from '@/components/stock/ReturnsCard';
import FundamentalsCard from '@/components/stock/FundamentalsCard';
import RatingsCard from '@/components/stock/RatingsCard';
import CommentsContainer from './CommentsContainer';

export default function StockContainer() {
    const { symbol = '' } = useParams();
    const navigate = useNavigate();
    const { user } = useSession();
    const { openTradeModal, openAddToListModal } = useModals();
    const loggedIn = Boolean(user);
    const [stock, setStock] = useState<StockDetail | null>(null);
    const [error, setError] = useState<api.ApiError | null>(null);
    const [portfolio, setPortfolio] = useState<Portfolio | null>(null);

    useEffect(() => {
        let ignore = false;
        setStock(null);
        setError(null);
        api.getStock(symbol).then((r) => { if (!ignore) setStock(r); }).catch((e: unknown) => {
            if (ignore) return;
            setError(e instanceof api.ApiError ? e : new api.ApiError(e instanceof Error ? e.message : 'Something went wrong.'));
        });
        return () => { ignore = true; };
    }, [symbol]);

    useEffect(() => {
        if (!loggedIn) { setPortfolio(null); return; }
        let ignore = false;
        api.getPortfolio().then((r) => { if (!ignore) setPortfolio(r); }).catch(() => { if (!ignore) setPortfolio(null); });
        return () => { ignore = true; };
    }, [loggedIn, symbol]);

    if (error) {
        return error.status === 404 ? (
            <Panel>
                <h1 className="m-0 text-[1.25rem] font-bold">Stock not found</h1>
                <p className="mb-0 mt-2 text-grey-700">There is no stock with the symbol "{symbol}". <Link to="/markets" className="text-sbu-red">Back to the markets</Link></p>
            </Panel>
        ) : (
            <p role="alert" className="text-sbu-red">{error.message}</p>
        );
    }
    if (stock === null) return <p className="text-grey-500">Loading...</p>;

    function requestTrade(current: StockDetail, account: Portfolio) {
        openTradeModal({
            symbol: current.symbol, name: current.name, price: current.price,
            cash: account.cash,
            held: account.positions.find((p) => p.symbol === current.symbol)?.shares ?? 0,
            initialSide: 'buy',
            onDone: () => navigate('/portfolio')
        });
    }

    const actions = loggedIn ? (
        <>
            <button type="button" disabled={portfolio === null} onClick={() => { if (portfolio) requestTrade(stock, portfolio); }} 
                    className="rounded-control bg-sbu-red px-4 py-1.5 text-[0.75rem] font-semibold text-sbu-white hover:bg-sbu-red-dark disabled:opacity-50">
                Trade
            </button>
            <button type="button" onClick={() => openAddToListModal({ symbol: stock.symbol, onDone: (listId) => navigate(`/lists/${listId}`) })} 
                    className="rounded-control border border-grey-500 bg-sbu-white px-4 py-1.5 text-[0.75rem] font-semibold hover:bg-grey-100">
                Add to List
            </button>
        </>
    ) : undefined;

    return (
        <div className="flex flex-col gap-4">
            <title>{`${stock.symbol} · Wolfiehood`}</title>
            <StockHeader stock={stock} actions={actions} />

            <div className="grid items-start gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-4">
                    <StatsCard stats={stock.stats} asOf={stock.asOf} />
                    <ReturnsCard returns={stock.returns} />
                </div>
                <div className="flex flex-col gap-4">
                    <FundamentalsCard fundamentals={stock.fundamentals} />
                    <RatingsCard symbol={stock.symbol} ratings={stock.ratings} />
                </div>
            </div>

            <CommentsContainer target={{ kind: 'stock', symbol: stock.symbol }} />
        </div>
    );
}