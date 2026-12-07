import type { ListSummary } from '@wolfie-lists/shared';
import ListSummaryCard from '@/components/lists/ListSummaryCard';


export default function ListSummaryGrid({ lists, empty = 'No lists to show.' }: { lists: ListSummary[]; empty?: string }) {
    if (lists.length === 0) {
        return <p className="py-3 text-grey-500">{empty}</p>;
    }
    return (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {lists.map((list) => <ListSummaryCard key={list.id} list={list} />)}
        </div>
    );
}

