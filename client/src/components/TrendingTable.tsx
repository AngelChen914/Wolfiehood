import { Link } from 'react-router';
import type { TrendingRow } from '@wolfie-lists/shared';
import { color, money, percentage } from '@/lib/format';

export default function TrendingTable({ rows }: { rows: TrendingRow[] }) {
    if (rows.length === 0) {
        return (<p className="py-5 text-center text-grey-500">No trends available right now.</p>);
    }

    const head = 'px-2 py-2 text-[0.8rem]';
    return (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[0.85rem]">
                <thead>
                    <tr className="border-b border-grey-200 text-left">
                        <th className={head}>Rank</th>
                        <th className={head}>Symbol</th>
                        <th className={head}>Score</th>
                        <th className={head}>Number of Investors</th>
                        <th className={head}>Bullish</th>
                        <th className={head}>Bearish</th>
                        <th className={head}>Price</th>
                        <th className={head}>Day Change</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.symbol} className="border-b border-grey-200">
                            <td className="px-2 py-2">{r.rank}</td>
                            <td className="px-2 py-2 font-bold">
                                <Link to={`/stocks/${r.symbol}`} className="text-sbu-red no-underline hover:underline">{r.symbol}</Link>
                            </td>
                            <td className="px-2 py-2">{r.score}</td>
                            <td className="px-2 py-2">{r.investors}</td>
                            <td className={`px-2 py-2 ${color(r.bullish)}`}>{r.bullish}</td>
                            <td className={`px-2 py-2 ${color(-r.bearish)}`}>{r.bearish}</td>
                            <td className="px-2 py-2">{money(r.price)}</td>
                            <td className={`px-2 py-2 ${color(r.dayChangePct)}`}>{percentage(r.dayChangePct)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}