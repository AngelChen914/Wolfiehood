import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { InvestorProfile, RecommendationListPage } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { color, money, percentage } from '@/lib/format';
import Panel from '@/components/common/Panel';
import Avatar from '@/components/common/Avatar';
import HoldingsTable from '@/components/investors/HoldingsTable';
import ListCard from '@/components/lists/ListCard';

export default function InvestorContainer() {
    const { id = '' } = useParams();
    const navigate = useNavigate();
    const [profile, setProfile] = useState<InvestorProfile | null>(null);
    const [lists, setLists] = useState<RecommendationListPage['items'] | null>(null);
    const [listsError, setListsError] = useState<string | null>(null);
    const [error, setError] = useState<api.ApiError | null>(null);

    useEffect(() => {
        let ignore = false;
        setProfile(null);
        setLists(null);
        setListsError(null);
        setError(null);

        api.getInvestor(id).then((r) => { if (!ignore) setProfile(r); }).catch((e: unknown) => {
            if (ignore) return;
            setError(e instanceof api.ApiError ? e : new api.ApiError(e instanceof Error ? e.message : 'Something went wrong.'));
        });

        api.getRecommendationLists(`ownerId=${encodeURIComponent(id)}&sort=date_desc`).then((r) => { if (!ignore) setLists(r.items); }).catch((e: unknown) => {
            if (ignore) return;
            setLists([]);
            setListsError(e instanceof Error ? e.message : 'The lists could not be loaded.');
        });
        return () => { ignore = true; };
    }, [id]);

    if (error) {
        return error.status === 404 ? (
            <Panel>
                <h1 className="m-0 text-[1.25rem] font-bold">Investor not found</h1>
                <p className="mb-0 mt-2 text-grey-700">
                    <Link to="/investors" className="text-sbu-red">Back to the leaderboard</Link>
                </p>
            </Panel>
        ) : (
            <p role="alert" className="text-sbu-red">{error.message}</p>
        );
    }
    if (profile === null) return <p className="text-grey-500">Loading</p>;

    return (
        <div className="flex flex-col gap-4">
            <title>{`${profile.userName} · Wolfiehood`}</title>
            <h1 className="m-0 text-[1.5rem] font-bold">Investor Profile</h1>

            <Panel>
                <div className="flex items-center gap-4">
                    <Avatar user={{ userName: profile.userName, avatarUrl: profile.avatarUrl }} size={2.25} />
                    <div>
                        <div className="text-[1.25rem] font-semibold">@{profile.userName}</div>
                        <div className="text-[0.8rem] text-grey-500">Rank #{profile.rank}</div>
                    </div>
                </div>
                <div className="mt-4 text-[1.25rem]">
                    Total return:{' '}
                    {profile.isPrivate || profile.totalReturn === null ? <span className="text-grey-500">Private</span> : <span className={color(profile.totalReturn)}>{percentage(profile.totalReturn)}</span>}
                </div>
                {!profile.isPrivate && <div className="text-[0.85rem] text-grey-700">Portfolio value: {money(profile.equity)}</div>}
            </Panel>

            <Panel title="Current Holdings">
                {profile.isPrivate || profile.holdings === null ? <p className="py-3 text-grey-500">This investor keeps their portfolio private.</p> : <HoldingsTable holdings={profile.holdings} />}
            </Panel>

            <section aria-label="Public Lists">
                <h2 className="mb-2 mt-0 text-[1rem] font-bold">Public Lists</h2>
                {lists === null ? <p className="text-grey-500">Loading lists</p> : listsError !== null ? <p role="alert" className="text-sbu-red">{listsError}</p>
                : lists.length === 0 ? <p className="text-grey-500">This investor has not published any lists yet.</p>
                : (
                    <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
                        {lists.map((list) => <ListCard key={list.id} list={list} onOpen={() => navigate(`/lists/${list.id}`)} />)}
                    </ul>
                )}
            </section>
        </div>
    );
}