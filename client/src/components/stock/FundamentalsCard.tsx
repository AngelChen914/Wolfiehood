import type { Fundamentals } from '@wolfie-lists/shared';
import { big, money } from '@/lib/format';
import Panel from '@/components/common/Panel';
 
export default function FundamentalsCard({ fundamentals: f }: { fundamentals: Fundamentals | null }) {
    const rows: [string, string][] = [
        ['Revenue', big(f?.revenue)],
        ['Net income', big(f?.netIncome)],
        ['EPS (diluted)', money(f?.epsDiluted)],
        ['Total assets', big(f?.totalAssets)],
        ['Liabilities', big(f?.totalLiabilities)],
        ['Equity', big(f?.equity)]
    ];

    return (
        <Panel title={f ? `Fundamentals (FY ${f.fiscalYear})` : 'Fundamentals'}>
            <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-2">
                {rows.map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-[0.7rem] text-grey-500">{label}</dt>
                        <dd className="m-0 text-[0.8rem] font-semibold">{value}</dd>
                    </div>
                ))}
            </dl>
            {!f && <p className="m-0 mt-2 text-[0.7rem] text-grey-500">No annual report is available.</p>}
        </Panel>
    );
}