// overview part of the market screen ( sectors today, top gainers/losers, most active)
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { MarketOverview, MoverRow } from '@wolfie-lists/shared';
import { color, shortDate, money, percentage } from '@/lib/format';

function Panel({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
    return (
        <section aria-label={title} className={`rounded-card bg-sbu-white p-4 shadow-card ${className}`}>
            {title && <h2 className=" mb-2 text-[0.9rem] font-bold">{title}</h2>}
            {children}
        </section>
    );
}

function Movers({ title, rows, className = '' }: { title: string; rows: MoverRow[]; className?: string }) {
    return (
        <Panel title={title} className={className}>
            {rows.length === 0 ? (
                <p className="m-0 text-[0.9rem] text-grey-500">work in progress</p>
            ) : (
                <table className="w-full text-[0.8rem]">
                    <tbody>
                        {rows.map((r) => (
                            <tr key={r.symbol} className="border-t border-grey-200">
                                <td className="py-1 font-bold">
                                    <Link to={`/stocks/${r.symbol}`} className="text-sbu-red no-underline hover:underline">{r.symbol}</Link>
                                </td>
                                <td className="text-right">{money(r.price)}</td>
                                <td className={`text-right ${color(r.dayChangePct)}`}>{percentage(r.dayChangePct)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </Panel>
    );
}

export default function OverviewView({ overview: o }: { overview: MarketOverview }) {
    return (
        <>
            <div className="flex items-baseline justify-between">
                <h1 className="m-0 text-[1.5rem] font-bold">Markets</h1>
                {o.asOf && <span className="text-[0.8rem] text-grey-500">Closing prices for {shortDate(o.asOf)}</span>}
            </div>

            {o.asOf === null ? (
                <Panel>
                    <p className="m-0 text-[0.9rem] text-grey-700">
                        Run prices script to show overview.
                    </p>
                </Panel>
            ) : (
                <>
                    <div className="grid gap-3 md:grid-cols-3">
                        {o.indexes.map((i) => (
                            <Panel key={i.code}>
                                <div className="flex justify-between font-bold">
                                    <span>{i.name}</span>
                                    <span className={color(i.dayChangePct)}>{percentage(i.dayChangePct)}</span>
                                </div>
                                <div className="mt-1 text-[0.8rem]">
                                    {i.up.toLocaleString()} up, {i.down.toLocaleString()} down today
                                </div>
                                <div className="text-[0.7rem] text-grey-500">
                                    Equal-weight average of {i.members.toLocaleString()} members.
                                </div>
                            </Panel>
                        ))}
                    </div>

                    <div className="grid gap-4 md:grid-cols-3 pt-4 pb-4">
                        <Panel title="Sectors today" className="h-full">
                            <table className="w-full border-collapse text-[0.875rem]">
                                <tbody>
                                    {o.sectors.map((s) => (
                                        <tr key={s.sector} className="border-t border-grey-100 first:border-t-0">
                                            <td className="py-1">{s.sector}</td>
                                            <td className="py-1 text-right text-grey-500">{s.members}</td>
                                            <td className={`py-1 pl-4 text-right ${color(s.dayChangePct)}`}>{percentage(s.dayChangePct)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </Panel>
                        <div className="flex flex-col gap-4">
                            <Movers title="Top gainers (S&P 500)" rows={o.gainers} />
                            <Movers title="Top losers (S&P 500)" rows={o.losers} />
                        </div>
                        <Movers title="Most active" rows={o.mostActive} className="h-full" />
                    </div>
                </>
            )}
        </>
    );
}