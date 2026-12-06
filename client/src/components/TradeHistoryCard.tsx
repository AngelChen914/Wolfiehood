
import { Link } from 'react-router';
import type { TradePage } from '@wolfie-lists/shared';
import { money, shortDate } from '@/lib/format';
import Panel from '@/components/Panel';
import PageButton from '@/components/PageButton';

function day(timestamp: string): string {
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime())? '-': date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function TradeHistory({ trades, onPage }: { trades: TradePage; onPage: (page: number) => void }) {
    const head = 'px-2 py-2 text-[0.75rem] font-semibold';
    return (
        <Panel title="Trade history">
            {trades.total === 0 ? (
                <p className="py-4 text-center text-grey-500">No trades yet. Your buys and sells will be listed here.</p>) : (
                <>
                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-[0.8rem]">
                            <thead>
                                <tr className="border-b border-grey-200 text-left">
                                    <th className={head}>Date</th>
                                    <th className={head}>Side</th>
                                    <th className={head}>Symbol</th>
                                    <th className={head}>Shares</th>
                                    <th className={head}>Price</th>
                                    <th className={head}>Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {trades.items.map((t) => (
                                    <tr key={t.id} className="border-b border-grey-100">
                                        <td className="px-2 py-1.5" title={`Filled at the close of ${shortDate(t.priceDate)}`}>{day(t.executedAt)}</td>
                                        <td className="px-2">{t.side === 'buy' ? 'Buy' : 'Sell'}</td>
                                        <td className="px-2 font-bold">
                                            <Link to={`/stocks/${t.symbol}`} className="text-sbu-red no-underline hover:underline">{t.symbol}</Link>
                                        </td>
                                        <td className="px-2">{t.shares.toLocaleString()}</td>
                                        <td className="px-2">{money(t.price)}</td>
                                        <td className="px-2">{money(t.total)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[0.75rem] text-grey-500">
                        <span>{trades.total.toLocaleString()} result{trades.total === 1 ? '' : 's'}</span>
                        <PageButton page={trades.page} pageSize={trades.pageSize} total={trades.total} onPage={onPage} />
                    </div>
                </>
            )}
        </Panel>
    );
}