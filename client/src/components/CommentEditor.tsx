import { useState } from 'react';

interface CommentEditorProps {
    initial?: string;
    placeholder?: string;
    submitLabel: string;
    onSubmit: (body: string) => Promise<void>;
    onCancel?: () => void;
}

export default function CommentEditor({ initial, placeholder = 'Add a comment', submitLabel, onSubmit, onCancel }: CommentEditorProps) {
    const [text, setText] = useState(initial ?? '');
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const body = text.trim();
    const valid = body !== '' && text.length <= 1000 && body !== (initial ?? '').trim();

    async function submit() {
        if (!valid || pending) return;
        setPending(true);
        setError(null);
        try {
            await onSubmit(body);
            if (initial === undefined) setText('');
        } catch (e) {
            setError(e instanceof Error ? e.message : 'The comment could not be saved.');
        } finally {
            setPending(false);
        }
    }

    return (
        <div className="flex flex-col gap-2">
            <textarea aria-label={placeholder} placeholder={placeholder} value={text} rows={initial === undefined ? 2 : 3}
                      maxLength={1000}
                      onChange={(event) => setText(event.target.value)}
                      className="w-full resize-y rounded-control border border-grey-300 p-2 text-[0.8rem]" />
            {error && <p role="alert" className="m-0 text-[0.75rem] text-sbu-red">{error}</p>}
            <div className="flex justify-end gap-2">
                {onCancel && (
                    <button type="button" onClick={onCancel} className="rounded-control border border-grey-500 bg-sbu-white px-4 py-1 text-[0.75rem] font-semibold hover:bg-grey-100">
                        Cancel
                    </button>
                )}
                <button type="button" disabled={!valid || pending} onClick={submit} className="rounded-control bg-sbu-red px-5 py-1 text-[0.75rem] font-semibold text-sbu-white hover:bg-sbu-red-dark disabled:opacity-40">
                    {pending ? 'Saving' : submitLabel}
                </button>
            </div>
        </div>
    );
}