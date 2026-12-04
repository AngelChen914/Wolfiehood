import MarketsContainer from '@/containers/MarketsContainer';
import OverviewContainer from '@/containers/OverviewContainer';

export default function MarketsPage() {
    return (
        <>
            <title>Markets · Wolfiehood</title>
            <OverviewContainer />
            <MarketsContainer />
        </>
    );
}