import { useState } from 'react';
import { Link } from 'react-router';
import type { CommentDTO, ReplyDTO } from '@wolfie-lists/shared';
import Avatar from '@/components/common/Avatar';
import CommentEditor from '@/components/comments/CommentEditor';
import { shortDate } from '@/lib/format';

interface CommentItemProps {
    comment: CommentDTO | ReplyDTO;
    viewerId: string | null;
    onLike: (comment: ReplyDTO) => void;
    onEdit: (id: string, body: string) => Promise<void>;
    onDelete: (comment: ReplyDTO) => void;
    onReply?: (parentId: string, body: string) => Promise<void>;
}

export default function CommentItem({ comment: c, viewerId, onLike, onEdit, onDelete, onReply }: CommentItemProps) {
    const [mode, setMode] = useState<'view' | 'edit' | 'reply'>('view');
    const replies = 'replies' in c ? c.replies : [];
    const isAuthor = viewerId !== null && viewerId === c.author.id;
    const link = 'border-0 bg-transparent p-0 text-[0.7rem] text-grey-700 hover:underline';

    return (
        <li className="list-none">
            <div className="flex items-center gap-2">
                <Avatar user={{ userName: c.author.userName, avatarUrl: c.author.avatarUrl }} size={1.5} />
                <Link to={`/investors/${c.author.id}`} className="text-[0.8rem] font-bold text-inherit no-underline hover:underline">
                    {c.author.userName}
                </Link>
                <span className="text-[0.7rem] text-grey-500">
                    {shortDate(c.createdAt)}{c.editedAt !== null && ' (edited)'}
                </span>
            </div>

            {mode === 'edit' ? (
                <div className="mt-2">
                    <CommentEditor initial={c.body} submitLabel="Save" onCancel={() => setMode('view')} onSubmit={async (body) => { await onEdit(c.id, body); setMode('view'); }} />
                </div>
            ) : (
                <p className="m-0 mt-1 whitespace-pre-wrap break-words text-[0.8rem]">{c.body}</p>
            )}

            {mode !== 'edit' && (
                <div className="mt-1 flex gap-3">
                    {viewerId !== null ? (
                        <button type="button" aria-pressed={c.likedByMe} onClick={() => onLike(c)} className={`${link} ${c.likedByMe ? 'font-bold text-sbu-red' : ''}`}>
                            Like ({c.likeCount})
                        </button>
                    ) : (
                        <span className="text-[0.7rem] text-grey-700">Like ({c.likeCount})</span>
                    )}
                    {viewerId !== null && onReply && (<button type="button" onClick={() => setMode(mode === 'reply' ? 'view' : 'reply')} className={link}>Reply</button>)}
                    {isAuthor && <button type="button" onClick={() => setMode('edit')} className={link}>Edit</button>}
                    {isAuthor && <button type="button" onClick={() => onDelete(c)} className={link}>Delete</button>}
                </div>
            )}

            {mode === 'reply' && onReply && (
                <div className="mt-2 ml-4">
                    <CommentEditor placeholder="Write a reply" submitLabel="Reply" onCancel={() => setMode('view')} onSubmit={async (body) => { await onReply(c.id, body); setMode('view'); }} />
                </div>
            )}

            {replies.length > 0 && (
                <ul className="m-0 mt-3 flex flex-col gap-3 border-l border-grey-200 p-0 pl-3">
                    {replies.map((r) => (<CommentItem key={r.id} comment={r} viewerId={viewerId} onLike={onLike} onEdit={onEdit} onDelete={onDelete} />))}
                </ul>
            )}
        </li>
    );
}