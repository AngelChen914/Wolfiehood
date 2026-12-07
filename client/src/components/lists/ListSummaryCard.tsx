import { Link } from 'react-router';
import type { ListSummary } from '@wolfie-lists/shared';
import { shortDate } from '@/lib/format';
import Avatar from '@/components/common/Avatar';

function dateTime(timestamp: string): string {
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function ListSummaryCard({ list }: { list: ListSummary }) {
    const more = list.stockCount > list.firstSymbols.length ? ', …' : '';
    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

    return (
        <Link to={`/lists/${list.id}`} className="block rounded-card bg-sbu-white p-4 text-inherit no-underline shadow-card hover:shadow-modal">
            <div className="font-semibold text-sbu-red">
                {list.publishedAt ? dateTime(list.publishedAt) : 'Draft'}
            </div>
            <div className="my-2 flex items-center gap-2">
                <Avatar user={{ userName: list.owner.userName, avatarUrl: list.owner.avatarUrl }} size={2.25} />
                <div>
                    <div className="text-[0.95rem]">{list.owner.userName}</div>
                    <div className="text-[0.8rem] text-grey-700">
                        {list.firstSymbols.length > 0 ? list.firstSymbols.join(', ') + more : 'No stocks'}
                    </div>
                </div>
            </div>
            {list.description && <p className="m-0 mb-2 line-clamp-2 text-[0.85rem]">{list.description}</p>}
            <div className="text-[0.7rem] text-grey-500">
                {plural(list.stockCount, 'stock')}, {plural(list.likeCount, 'like')}, {plural(list.commentCount, 'comment')}, updated {shortDate(list.updatedAt)}
            </div>
        </Link>
    );
}
