/**
 * AuthCard.tsx
 *
 * The white card the login and sign up forms sit in, with the logo above it
 * leading back to the splash screen.
 */
import type { ReactNode } from 'react';

export default function AuthCard({ label, children }: { label: string; children: ReactNode }) {
    return (
        <section aria-label={label} className="flex w-full max-w-[26rem] flex-col items-center gap-5">
            <div className="flex w-full flex-col gap-5 rounded-modal bg-sbu-white p-7 shadow-modal">
                {children}
            </div>
        </section>
    );
}
