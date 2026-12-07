import { Link } from 'react-router';
import type { Position } from '@wolfie-lists/shared';
import { color, money, percentage } from '@/lib/format';
import Panel from '@/components/common/Panel';

export default function PositionsTable({ positions, onSell }: { positions: Position[]; onSell: (position: Position) => void }) {
    const head = 'px-2 py-2 text-[0.8rem] font-semibold';
    return (
        <Panel title="Positions">
            {positions.length === 0 ? (
                <p className="py-4 text-center text-grey-500">
                    You do not own any stocks. Place one on the{' '}
                    <Link to="/markets" className="text-sbu-red">Markets</Link> screen.
                </p>
            ) : (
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
                                <th className={head}><span className="sr-only">Actions</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {positions.map((p) => (
                                <tr key={p.symbol} className="border-b border-grey-100">
                                    <td className="px-2 py-1.5 font-bold">
                                        <Link to={`/stocks/${p.symbol}`} title={p.name} className="text-sbu-red no-underline hover:underline">
                                            {p.symbol}
                                        </Link>
                                    </td>
                                    <td className="px-2">{p.shares.toLocaleString()}</td>
                                    <td className="px-2">{money(p.avgCost)}</td>
                                    <td className="px-2">{money(p.price)}</td>
                                    <td className={`px-2 ${color(p.dayChangePct)}`}>{percentage(p.dayChangePct)}</td>
                                    <td className="px-2">{money(p.value)}</td>
                                    <td className={`px-2 ${color(p.gainPct)}`}>{percentage(p.gainPct)}</td>
                                    <td className="px-2">
                                        <button type="button" aria-label={`Sell ${p.symbol}`} onClick={() => onSell(p)} className="rounded-control border border-grey-500 bg-sbu-white px-3 py-0.5 text-[0.75rem] font-semibold hover:bg-grey-100">
                                            Sell
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Panel>
    );
}