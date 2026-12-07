import { Link } from 'react-router';
import type { Holding } from '@wolfie-lists/shared';
import { color, money, percentage } from '@/lib/format';

export default function HoldingsTable({ holdings }: { holdings: Holding[] }) {
    if (holdings.length === 0) {
        return <p className="py-3 text-grey-500">This investor holds no stocks right now.</p>;
    }

    const head = 'px-2 py-2 text-[0.75rem] font-semibold';
    return (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[0.8rem]">
                <thead>
                    <tr className="border-b border-grey-200 text-left">
                        <th className={head}>Symbol</th>
                        <th className={head}>Shares</th>
                        <th className={head}>Avg cost</th>
                        <th className={head}>Price</th>
                        <th className={head}>Day</th>
                        <th className={head}>Value</th>
                        <th className={head}>Gain</th>
                    </tr>
                </thead>
                <tbody>
                    {holdings.map((h) => (
                        <tr key={h.symbol} className="border-b border-grey-100">
                            <td className="px-2 py-1.5 font-bold">
                                <Link to={`/stocks/${h.symbol}`} title={h.name} className="text-sbu-red no-underline hover:underline">
                                    {h.symbol}
                                </Link>
                            </td>
                            <td className="px-2">{h.shares.toLocaleString()}</td>
                            <td className="px-2">{money(h.avgCost)}</td>
                            <td className="px-2">{money(h.price)}</td>
                            <td className={`px-2 ${color(h.dayChangePct)}`}>{percentage(h.dayChangePct)}</td>
                            <td className="px-2">{money(h.value)}</td>
                            <td className={`px-2 ${color(h.gainPct)}`}>{percentage(h.gainPct)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
