import { Link } from 'react-router';
import type { StockSummary } from '@wolfie-lists/shared';
import { color, compress, money, percentage } from '@/lib/format';

export default function StocksTable({ rows }: { rows: StockSummary[] }) {
    if (rows.length === 0) {
        return <p className="py-5 text-center text-grey-500">No stocks available.</p>;
    }
    const head = 'px-2 py-2 text-[0.8rem]';
    return (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[0.8rem]">
                <thead>
                    <tr className="border-b border-grey-200 text-left">
                        <th className={head}>Symbol</th>
                        <th className={head}>Name</th>
                        <th className={head}>Sector</th>
                        <th className={head}>Price</th>
                        <th className={head}>Day</th>
                        <th className={head}>Volume</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((s) => (
                        <tr key={s.symbol} className="border-b border-grey-200">
                            <td className="px-2 font-bold">
                                <Link to={`/stocks/${s.symbol}`} className="text-sbu-red no-underline hover:underline">
                                    {s.symbol}
                                </Link>
                            </td>
                            <td className="px-2 py-1">
                                {s.name}
                                {s.type === 'etf' && (
                                    <span className="ml-1 rounded bg-grey-200 px-1 text-[0.5rem] text-grey-700">ETF</span>
                                )}
                            </td>
                            <td className="px-2">{s.sector ?? '-'}</td>
                            <td className="px-2 ">{money(s.price)}</td>
                            <td className={`px-2  ${color(s.dayChangePct)}`}>{percentage(s.dayChangePct)}</td>
                            <td className="px-2 py-1.5">{compress(s.stockVolume)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}