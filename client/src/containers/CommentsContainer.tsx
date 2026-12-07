import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { CommentDTO, CommentSort, ReplyDTO } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { useModals } from '@/context/ModalContext';
import { useSession } from '@/context/SessionContext';
import Panel from '@/components/common/Panel';
import CommentEditor from '@/components/comments/CommentEditor';
import CommentItem from '@/components/comments/CommentItem';

export default function CommentsContainer({ target }: { target: api.CommentTarget }) {
    const { user } = useSession();
    const { askConfirm, inform } = useModals();
    const location = useLocation();
    const viewerId = user?.id ?? null;
    const targetKey = target.kind === 'stock' ? `stock:${target.symbol}` : `list:${target.listId}`;
    const [sort, setSort] = useState<CommentSort>('newest');
    const [items, setItems] = useState<CommentDTO[] | null>(null);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [error, setError] = useState<string | null>(null);
    const [loadingMore, setLoadingMore] = useState(false);
    const [version, setVersion] = useState(0);

    useEffect(() => {
        let ignore = false;
        setItems(null);
        api.getComments(target, sort, 1).then((r) => { if (!ignore) { setItems(r.items); setTotal(r.total); setPage(1); setError(null); } }).catch((e: Error) => { if (!ignore) setError(e.message); });
        return () => { ignore = true; };
    }, [targetKey, sort, viewerId, version]);

    async function showMore() {
        setLoadingMore(true);
        try {
            const r = await api.getComments(target, sort, page + 1);
            setItems((list) => [...(list ?? []), ...r.items]);
            setTotal(r.total);
            setPage(page + 1);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'More comments could not be loaded.');
        } finally {
            setLoadingMore(false);
        }
    }

    function patch(id: string, change: Partial<ReplyDTO>) {
        setItems((list) => list && list.map((c) => c.id === id ? { ...c, ...change } : { ...c, replies: c.replies.map((r) => (r.id === id ? { ...r, ...change } : r)) }));
    }

    async function post(body: string) {
        await api.postComment(target, body);
        setVersion((v) => v + 1);
    }

    async function reply(parentId: string, body: string) {
        const created = await api.replyToComment(parentId, body);
        setItems((list) => list && list.map((c) => (c.id === parentId ? { ...c, replies: [...c.replies, created] } : c)));
    }

    async function edit(id: string, body: string) {
        const saved = await api.editComment(id, body);
        patch(id, { body: saved.body, editedAt: saved.editedAt });
    }

    async function like(comment: ReplyDTO) {
        try {
            const state = comment.likedByMe ? await api.unlikeComment(comment.id) : await api.likeComment(comment.id);
            patch(comment.id, { likedByMe: state.liked, likeCount: state.likeCount });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'The like could not be saved.');
        }
    }

    async function remove(comment: ReplyDTO) {
        await api.deleteComment(comment.id);
        const wasTopLevel = items?.some((c) => c.id === comment.id) ?? false;
        setItems((list) => list && list.filter((c) => c.id !== comment.id).map((c) => ({ ...c, replies: c.replies.filter((r) => r.id !== comment.id) })));
        if (wasTopLevel) setTotal((t) => Math.max(0, t - 1));
    }

    function requestDelete(comment: ReplyDTO) {
        const hasReplies = (items?.find((c) => c.id === comment.id)?.replies.length ?? 0) > 0;
        askConfirm({
            title: 'Delete Comment?',
            message: hasReplies ? 'This comment and its replies will be permanently deleted.' : 'This comment will be permanently deleted.',
            acceptLabel: 'Delete Comment',
            onAccept: () => {
                remove(comment).catch((e: Error) => inform({ title: 'Could Not Delete Comment', message: e.message }));
            }
        });
    }

    return (
        <Panel className="p-5">
            <div className="mb-3 flex items-center justify-between">
                <h2 className="m-0 text-[0.9rem] font-bold">Comments ({total})</h2>
                <label className="flex items-center gap-2 text-[0.75rem]">
                    Sort
                    <select aria-label="Sort comments" value={sort} onChange={(e) => setSort(e.target.value as CommentSort)}
                            className="rounded-control border border-grey-300 bg-sbu-white px-2 py-1 text-[0.75rem]">
                        <option value="newest">Newest</option>
                        <option value="liked">Most liked</option>
                    </select>
                </label>
            </div>

            {viewerId !== null ? (
                <CommentEditor submitLabel="Post" onSubmit={post} />
            ) : (
                <p className="m-0 text-[0.8rem] text-grey-700">
                    <Link to="/login" state={{ from: location }} className="text-sbu-red">Log in</Link> to join the discussion.
                </p>
            )}

            {error && <p role="alert" className="mb-0 mt-3 text-[0.8rem] text-sbu-red">{error}</p>}

            {items === null && !error && <p className="mt-4 text-grey-500">Loading comments</p>}
            {items !== null && items.length === 0 && <p className="mt-4 text-center text-grey-500">No comments yet.</p>}
            {items !== null && items.length > 0 && (
                <ul className="m-0 mt-3 flex flex-col p-0">
                    {items.map((c) => (
                        <div key={c.id} className="border-t border-grey-100 py-3 first:border-t-0">
                            <CommentItem comment={c} viewerId={viewerId} onLike={like} onEdit={edit} onDelete={requestDelete} onReply={reply} />
                        </div>
                    ))}
                </ul>
            )}

            {items !== null && items.length < total && (
                <button type="button" disabled={loadingMore} onClick={showMore} className="mt-2 rounded-control border border-grey-500 bg-sbu-white px-4 py-1.5 text-[0.75rem] font-semibold hover:bg-grey-100 disabled:opacity-50">
                    {loadingMore ? 'Loading' : 'Show more'}
                </button>
            )}
        </Panel>
    );
}