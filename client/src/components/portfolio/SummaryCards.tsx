import type { Portfolio } from '@wolfie-lists/shared';
import { color, money, percentage } from '@/lib/format';
import Panel from '@/components/common/Panel';

function Card({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <Panel>
            <div className="text-[0.7rem] text-grey-500">{label}</div>
            <div className="text-[1.25rem] font-semibold">{children}</div>
        </Panel>
    );
}

export default function SummaryCards({ portfolio: p }: { portfolio: Portfolio }) {
    return (
        <div className="grid gap-3 md:grid-cols-3">
            <Card label="Equity">
                {money(p.equity)}
                <div className="text-[0.8rem] font-normal">
                    <span className={color(p.totalReturn)}>{percentage(p.totalReturn)}</span>
                    <span className="ml-1 text-[0.7rem] text-grey-500">since {money(p.startingCash)}</span>
                </div>
            </Card>
            <Card label="Cash">{money(p.cash)}</Card>
            <Card label="Holdings">{money(p.holdingsValue)}</Card>
        </div>
    );
}