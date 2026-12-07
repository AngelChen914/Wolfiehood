import type { StockStats } from '@wolfie-lists/shared';
import { compress, money, shortDate } from '@/lib/format';
import Panel from '@/components/common/Panel';

export default function StatsCard({ stats, asOf }: { stats: StockStats; asOf: string | null }) {
    const cap = stats.marketCap === null || stats.marketCap === undefined ? '-' : `$${compress(stats.marketCap)}`;
    const ratio = stats.peRatio === null || stats.peRatio === undefined ? '-' : stats.peRatio.toFixed(1);
    const rows: [string, string][] = [
        ['Open', money(stats.open)],
        ['Day high', money(stats.dayHigh)],
        ['Day low', money(stats.dayLow)],
        ['Volume', compress(stats.volume)],
        ['52 week high', money(stats.week52High)],
        ['52 week low', money(stats.week52Low)],
        ['Average volume', compress(stats.avgVolume)],
        ['Market cap', cap],
        ['P/E ratio', ratio],
        ['As of', shortDate(asOf)]
    ];

    return (
        <Panel title="Statistics">
            <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-2">
                {rows.map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-[0.65rem] text-grey-500">{label}</dt>
                        <dd className="m-0 text-[0.8rem] font-semibold">{value}</dd>
                    </div>
                ))}
            </dl>
        </Panel>
    );
}