import { Link } from 'react-router';
import type { InvestorRow } from '@wolfie-lists/shared';
import { color, percentage } from '@/lib/format';
import Avatar from '@/components/common/Avatar';

export default function LeaderboardTable({ rows }: { rows: InvestorRow[] }) {
    if (rows.length === 0) {
        return <p className="py-5 text-center text-grey-500">No investors found.</p>;
    }

    const head = 'px-2 py-2 text-[0.8rem]';
    return (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[0.85rem]">
                <thead>
                    <tr className="border-b border-grey-200 text-left">
                        <th className={head}>Rank</th>
                        <th className={head}>User Name</th>
                        <th className={head}>Total Return</th>
                        <th className={head}>Published Lists</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.id} className="border-b border-grey-200">
                            <td className="px-2 py-2">{r.rank}</td>
                            <td className="px-2 py-2">
                                <Link to={`/investors/${r.id}`} className="flex items-center gap-2 text-sbu-red no-underline hover:underline">
                                    <Avatar user={{userName: r.userName, avatarUrl:r.avatarUrl}} size={2.25}/>
                                    @{r.userName}
                                </Link>
                            </td>
                            <td className={`px-2 py-2 ${r.totalReturn === null ? 'text-grey-500' : color(r.totalReturn)}`}> {r.totalReturn === null ? 'Private' : percentage(r.totalReturn)} </td>
                            <td className="px-2 py-2">{r.publishedLists}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}