import { Link } from 'react-router';
import { RATINGS, RATING_LABELS, type RatingSummary } from '@wolfie-lists/shared';
import { money } from '@/lib/format';
import Panel from '@/components/common/Panel';

export default function RatingsCard({ symbol, ratings }: { symbol: string; ratings: RatingSummary }) {
    return (
        <Panel title={`What ${ratings.total} ${ratings.total === 1 ? 'list says' : 'lists say'}`}>
            {ratings.total === 0 ? (<p className="m-0 text-[0.8rem] text-grey-500">No published list rates this stock yet.</p>
            ) : (
                <>
                    <ul className="m-0 list-none p-0 text-[0.75rem]">
                        {RATINGS.map((key) => (
                            <li key={key} className="flex justify-between border-t border-grey-100 py-1 first:border-t-0">
                                <span>{RATING_LABELS[key]}</span>
                                <span>{ratings.counts[key]}</span>
                            </li>
                        ))}
                    </ul>
                    <p className="m-0 mt-2 text-[0.75rem]">
                        Average target: <strong>{money(ratings.averageTarget)}</strong>
                        {' · '}
                        <Link to={`/lists?symbol=${encodeURIComponent(symbol)}`} className="text-sbu-red">See the lists</Link>
                    </p>
                </>
            )}
        </Panel>
    );
}