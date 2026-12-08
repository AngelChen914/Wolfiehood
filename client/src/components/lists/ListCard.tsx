/**
 * ListCard.tsx
 *
 * One card on the home screen: the list's name, how much of it is done, and
 * duplicate and delete buttons. It is drawn from the list's METADATA, so it
 * works without the list's items ever having been loaded.
 *
 * PRESENTATIONAL: everything it shows arrives as props and everything it does
 * is a callback prop. It has no idea there is a server.
 */
import type { KeyboardEvent } from 'react';
import type { RecommendationListMetadata } from '@wolfie-lists/shared';
import { Link } from 'react-router';

interface ListCardProps {
    list: RecommendationListMetadata;
    onOpen: () => void;
}

function formatDate(date: string): string {
    return new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short'
    }).format(new Date(date));
}

export default function ListCard({ list, onOpen }: ListCardProps) {
    function handleKeyDown(event: KeyboardEvent<HTMLLIElement>) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onOpen();
    }

    return (
        <li
            className="group flex cursor-pointer flex-col rounded-card border border-grey-200 bg-sbu-white p-4 shadow-card
            hover:-translate-y-px hover:shadow-card-hover
            focus-visible:outline-sbu-red"
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={handleKeyDown}
            aria-label={`Open recommendation list by ${list.owner}`}>
            <div className="flex items-center justify-between gap-3">
                <span className="text-[1rem] font-bold text-sbu-black">
                    {list.publishedAt === null ? 'Draft' : formatDate(list.publishedAt)}
                </span>

                <Link to={`/investors/${list.ownerId}`} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}
                className="text-[0.8rem] text-grey-500 hover:text-sbu-red hover:underline">
                @{list.owner}
            </Link>
            </div>

            <p className="mt-3 line-clamp-3 min-h-[3.75rem] text-[0.9rem] text-grey-700">
                {list.description || 'No description provided.'}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
                {list.symbols.length === 0 ? (
                    <span className="text-[0.8rem] text-grey-500">
                        No stocks yet
                    </span>
                ) : (
                    <>
                        {list.symbols.map((symbol) => (
                            <span key={symbol} className="rounded-control bg-grey-100 px-2.5 py-1 text-[0.8rem] font-semibold">
                                {symbol}
                            </span>
                        ))}

                        {list.itemCount > list.symbols.length && (
                            <span className="text-[0.8rem] text-grey-500">
                                + {list.itemCount - list.symbols.length} more
                            </span>
                        )}
                    </>
                )}
            </div>

            <div className="mt-4 flex items-center gap-4 border-t border-grey-200 pt-3 text-[0.8rem] text-grey-500">
                <span>{list.itemCount} stocks</span>
                <span>{list.likeCount} likes</span>
                <span>{list.commentCount} comments</span>
            </div>
        </li>
    );
}