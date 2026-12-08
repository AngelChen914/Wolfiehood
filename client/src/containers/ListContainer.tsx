import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { RecommendationListDTO } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { useModals } from '@/context/ModalContext';
import { useSession } from '@/context/SessionContext';
import Avatar from '@/components/common/Avatar';
import ItemsTable from '@/components/lists/ItemsTable';
import CommentsContainer from '@/containers/CommentsContainer';

const dateTime = (iso: string) => new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
const dateOnly = (iso: string) => new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date(iso));
const BUTTON = `cursor-pointer rounded-control border border-grey-300 bg-sbu-white px-3 py-1.5 text-[0.8rem] font-semibold hover:bg-grey-100 disabled:cursor-default disabled:opacity-60`;
const PRIMARY = `cursor-pointer rounded-control bg-sbu-red px-3 py-1.5 text-[0.8rem] font-semibold text-sbu-white hover:bg-sbu-red-dark disabled:cursor-default disabled:opacity-60`;

export default function ListContainer() {
    const { id = '' } = useParams();
    const navigate = useNavigate();
    const { user } = useSession();
    const { openEditListModal, askConfirm, inform } = useModals();
    const userId = user?.id ?? null;
    const [list, setList] = useState<RecommendationListDTO | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const [liking, setLiking] = useState(false);

    useEffect(() => {
        let current = true;
        setList(null);
        setProblem(null);
        api.getRecommendationList(id).then((found) => { if (current) setList(found); }).catch((error: unknown) => {
            if (!current) return;
            setProblem(error instanceof api.ApiError && error.status === 404 ? 'There is no such list.' : error instanceof Error ? error.message : 'The list could not be loaded.');
        });
        return () => { current = false; };
    }, [id, userId]);

    if (problem !== null) {
        return (
            <section aria-label="List" className="rounded-card bg-sbu-white p-5 shadow-card">
                <p id="list-problem" role="alert" className="m-0 text-sbu-red-dark">{problem}</p>
                <p className="mb-0 mt-3"><Link to="/lists" className="text-sbu-red">Back to the lists</Link></p>
            </section>
        );
    }
    if (list === null) {
        return <p id="list-loading" className="py-8 text-center text-grey-600">Loading the list</p>;
    }

    const isDraft = list.publishedAt === null;
    const loggedIn = user !== null;

    function editList(current: RecommendationListDTO) {
        openEditListModal({ list: current, onSaved: (saved) => setList(saved) });
    }

    async function toggleLike(current: RecommendationListDTO) {
        if (liking) return;
        setLiking(true);
        try {
            const state = current.likedByMe ? await api.unlikeRecommendationList(current.id) : await api.likeRecommendationList(current.id);
            setList((shown) => (shown === null ? shown : { ...shown, likedByMe: state.liked, likeCount: state.likeCount }));
        } catch (error) {
            inform({ title: 'The Like Was Not Saved', message: error instanceof Error ? error.message : 'The like could not be saved.' });
        } finally {
            setLiking(false);
        }
    }

    function deleteList(current: RecommendationListDTO) {
        const what = current.publishedAt === null ? 'this draft' : `the list published ${dateTime(current.publishedAt)}`;
        askConfirm({
            title: 'Delete List?',
            message: `Are you sure you want to permanently delete ${what}? Its comments and likes are deleted too. Copies of this list are not affected.`,
            acceptLabel: 'Delete List',
            onAccept: () => {
                api.deleteRecommendationList(current.id).then(() => navigate('/lists', { replace: true })).catch((error: Error) => inform({ title: 'Could Not Delete the List', message: error.message }));
            }
        });
    }

    async function copyList(current: RecommendationListDTO) {
        try {
            const copy = await api.duplicateRecommendationList(current.id);
            const newList = await api.getRecommendationList(copy.id);

            openEditListModal({
                list: newList,
                onSaved: (saved) => {
                    setList(saved);
                    navigate(`/lists/${saved.id}`, { replace: true });
                }
            });

            navigate(`/lists/${copy.id}`);
        } catch (error) {
            inform({
                title: 'Could Not Copy the List',
                message: error instanceof Error ? error.message : 'The list could not be copied.'
            });
        }
    }

    return (
        <div className="flex flex-col gap-5">
            <section aria-label="List" className="rounded-card bg-sbu-white p-5 shadow-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 id="list-title" className="m-0 text-[1.125rem] font-bold">
                            {isDraft ? 'Draft' : dateTime(list.publishedAt!)}
                        </h2>
                        <div className="mt-1 flex items-center gap-2 text-[0.8rem]">
                            <Avatar user={{ email: list.owner, avatarUrl: list.ownerAvatarUrl }} size={1.25} />
                            <Link id="list-owner" to={`/investors/${list.ownerId}`} className="font-semibold text-sbu-black hover:text-sbu-red hover:underline">
                                {list.owner}
                            </Link>
                            <span className="text-grey-500">· updated {dateOnly(list.updatedAt)}</span>
                        </div>
                    </div>

                    <div className="flex gap-2">
                        {loggedIn && !isDraft ? (
                            <button id="like-list-button" type="button" disabled={liking} onClick={() => toggleLike(list)} aria-pressed={list.likedByMe} className={`${BUTTON} ${list.likedByMe ? 'border-sbu-red text-sbu-red' : ''}`}>
                                {list.likedByMe ? 'Liked' : 'Like'} ({list.likeCount})
                            </button>
                        ) : (
                            <span id="list-like-count" className="self-center text-[0.8rem] text-grey-500">
                                {list.likeCount} {list.likeCount === 1 ? 'like' : 'likes'}
                            </span>
                        )}
                        {loggedIn && !isDraft && (<button id="copy-list-button" type="button" onClick={() => copyList(list)} className={BUTTON}>Copy</button>)}
                        {list.isMine && isDraft && (<button id="edit-list-button" type="button" onClick={() => editList(list)} className={PRIMARY}>Edit</button>)}
                        {list.isMine && (<button id="delete-list-button" type="button" onClick={() => deleteList(list)} className={BUTTON}>Delete</button>)}
                    </div>
                </div>

                <p id="list-description" className="mb-3 mt-3 text-[0.875rem] text-grey-700">
                    {list.description || 'No description provided.'}
                </p>

                <ItemsTable items={list.items} />
            </section>
            {!isDraft && <CommentsContainer target={{ kind: 'list', listId: list.id }} />}
        </div>
    );
}