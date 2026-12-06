import type { ReactNode } from 'react';
import type { StockDetail } from '@wolfie-lists/shared';
import { color, money, percentage } from '@/lib/format';

const INDEX_LABELS: Record<string, string> = { SP500: 'S&P 500', DOW30: 'Dow 30', NASDAQ: 'NASDAQ' };

export default function StockHeader({ stock, actions }: { stock: StockDetail; actions?: ReactNode }) {
    const details = [
        stock.exchange,
        stock.sector ?? '-',
        ...(stock.type === 'etf' ? ['ETF'] : []),
        ...stock.indexes.map((i) => INDEX_LABELS[i] ?? i)
    ].join(' · ');

    return (
        <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
                <h1 className="m-0 text-[1rem] font-normal">
                    <span className="font-semibold">{stock.symbol}</span> {stock.name}
                </h1>
                <div className="text-[0.7rem] text-grey-500">{details}</div>
            </div>
            <div className="flex items-center gap-3">
                <span className="text-[1rem]">{money(stock.price)}</span>
                <span className={`text-[0.8rem] ${color(stock.dayChangePct)}`}>{percentage(stock.dayChangePct)}</span>
                {actions}
            </div>
        </div>
    );
}