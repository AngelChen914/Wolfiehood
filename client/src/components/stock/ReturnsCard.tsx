import type { StockReturns } from '@wolfie-lists/shared';
import { color, percentage } from '@/lib/format';
import Panel from '@/components/common/Panel';

export default function ReturnsCard({ returns }: { returns: StockReturns }) {
    const periods: [string, number | null | undefined][] = [
        ['1W', returns.w1], ['1M', returns.m1], ['3M', returns.m3], ['6M', returns.m6], ['1Y', returns.y1]
    ];

    return (
        <Panel title="Returns">
            <dl className="m-0 grid grid-cols-5 gap-2">
                {periods.map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-[0.65rem] text-grey-500">{label}</dt>
                        <dd className={`m-0 text-[0.8rem] font-semibold ${color(value)}`}>{percentage(value)}</dd>
                    </div>
                ))}
            </dl>
        </Panel>
    );
}