// Page button for market
interface PageProps {
    page: number;
    pageSize: number;
    total: number;
    onPage: (page: number) => void;
}

export default function Pager({ page, pageSize, total, onPage }: PageProps) {
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const button = `rounded-control border px-3 py-1 text-[0.8rem] font-semibold hover:not-disabled:bg-grey-100 disabled:cursor-default disabled:text-grey-500`;
    return (
        <div className="flex items-center justify-between pt-3 text-[0.9rem]">
            <span>{total.toLocaleString()} results</span>
            <span className="flex items-center gap-3">
                <button type="button" className={button} disabled={page <= 1} onClick={() => onPage(page - 1)}>
                    Previous
                </button>
                <span className="font-semibold">Page {page.toLocaleString()} of {pages.toLocaleString()}</span>
                <button type="button" className={button} disabled={page >= pages} onClick={() => onPage(page + 1)}>
                    Next
                </button>
            </span>
        </div>
    );
}