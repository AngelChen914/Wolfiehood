import type { RecommendationListMetadata } from '@wolfie-lists/shared';
import ListCard from './ListCard';

interface RecommendationListsViewProps {
    lists: RecommendationListMetadata[];
    isLoading: boolean;
    onOpen: (list: RecommendationListMetadata) => void;
}

export default function RecommendationListsView({lists, isLoading, onOpen}: RecommendationListsViewProps) {
    return (
        <section aria-label="Recommendation Lists" className="relative flex min-h-0 flex-1 flex-col px-6 pt-5 max-[46rem]:px-3.5 max-[46rem]:pt-4">
            {lists.length > 0 ? (
                <ul aria-label="Recommendation lists" className="grid grid-cols-1 gap-4 pb-6 md:grid-cols-2">
                    {lists.map((list) => (
                        <ListCard
                            key={list.id}
                            list={list}
                            onOpen={() => onOpen(list)}
                        />
                    ))}
                </ul>
            ) : (
                <p className="m-auto py-8 text-center text-[1rem] text-grey-500">
                    {isLoading ? 'Loading recommendation lists…' : 'No recommendation lists found.'}
                </p>
            )}
        </section>
    );
}