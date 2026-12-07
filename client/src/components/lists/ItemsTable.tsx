import { Link } from 'react-router';
import { RATING_LABELS, ratingFromScore, type RecommendationItemDTO } from '@wolfie-lists/shared';

interface ItemsTableProps {
    items: RecommendationItemDTO[];
}

const money = (value: number | null) => (value === null ? '-' : `$${value.toFixed(2)}`);
const percentage = (fraction: number | null) => fraction === null ? '-' : `${fraction > 0 ? '+' : ''}${(fraction * 100).toFixed(2)}%`;
const changeColor = (fraction: number | null) => fraction === null || fraction === 0 ? 'text-grey-600' : fraction > 0 ? 'text-emerald-700' : 'text-sbu-red-dark';

export default function ItemsTable({ items }: ItemsTableProps) {
    if (items.length === 0) {
        return <p id="list-items-empty" className="m-0 py-4 text-[0.875rem] text-grey-500">This list has no stocks yet.</p>;
    }

    return (
        <div className="overflow-x-auto">
            <table id="list-items-table" className="w-full border-collapse text-left text-[0.8rem]">
                <thead>
                    <tr className="border-b border-grey-200 text-[0.7rem] uppercase tracking-wide text-grey-500">
                        <th scope="col" className="py-2 pr-3">Symbol</th>
                        <th scope="col" className="pr-3">Name</th>
                        <th scope="col" className="pr-3">Rating</th>
                        <th scope="col" className="pr-3">Price</th>
                        <th scope="col" className="pr-3">Day</th>
                        <th scope="col" className="pr-3">Target</th>
                        <th scope="col">Note</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((item) => {
                        const rating = ratingFromScore(item.rating);
                        return (
                            <tr key={item.symbol} data-symbol={item.symbol} className="border-b border-grey-100">
                                <td className="py-2 pr-3 font-bold">
                                    <Link to={`/stocks/${item.symbol}`} className="text-sbu-red no-underline hover:underline">
                                        {item.symbol}
                                    </Link>
                                </td>
                                <td className="pr-3">{item.name}</td>
                                <td className="pr-3 font-semibold">
                                    {rating === null ? '-' : RATING_LABELS[rating]}
                                </td>
                                <td className="pr-3">{money(item.price)}</td>
                                <td className={`pr-3 ${changeColor(item.dayChangePct)}`}>
                                    {percentage(item.dayChangePct)}
                                </td>
                                <td className="pr-3">{money(item.targetPrice)}</td>
                                <td className="text-grey-600">{item.note ?? ''}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}