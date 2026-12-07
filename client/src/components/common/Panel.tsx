import type { ReactNode } from 'react';

export default function Panel({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
    return (
        <section aria-label={title} className={`rounded-card bg-sbu-white p-4 shadow-card ${className}`}>
            {title && <h2 className="mb-2 text-[0.9rem] font-bold">{title}</h2>}
            {children}
        </section>
    );
}
