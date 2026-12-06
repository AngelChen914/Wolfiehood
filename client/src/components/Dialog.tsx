import { useEffect, useRef, type ReactNode } from 'react';

export default function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = ref.current;
        if (dialog && !dialog.open) dialog.showModal();
    }, []);

    return (
        <dialog ref={ref} aria-labelledby="dialog-title" onClose={onClose}
                onClick={(event) => { if (event.target === ref.current) onClose(); }}
                className="m-auto w-full max-w-[30rem] overflow-hidden rounded-modal border-0 bg-sbu-white p-0 shadow-modal backdrop:bg-black/40">
            <div className="bg-sbu-red px-6 py-4 text-sbu-white">
                <h2 id="dialog-title" className="m-0 text-[1.2rem] font-bold">{title}</h2>
            </div>
            <div className="flex flex-col gap-4 p-6">
                {children}
            </div>
        </dialog>
    );
}