import * as api from '@/lib/api';
import type { Portfolio } from '@wolfie-lists/shared';
import { money } from '@/lib/format';
import Dialog from '@/components/Dialog';
import Form from '@/components/Form';

export default function ConfirmResetModal({onClose, onDone }: {
    onClose: () => void;
    onDone: (portfolio: Portfolio) => void;
}) {
    async function reset() {
        onDone(await api.resetPortfolio());
    }

    return (
        <Dialog title="Start over?" onClose={onClose}>
            <p className="m-0 text-[0.9rem]">
                This erases all of your positions and trades and restores your cash back to {money(100000)}.
            </p>
            <Form id="reset-form" onSubmit={reset}>
                <Form.Error />
                <Form.Submit pendingLabel="Starting Over">Start Over</Form.Submit>
            </Form>
            <button type="button" onClick={onClose}
                    className="rounded-control border border-grey-500 bg-sbu-white px-5 py-2 text-[0.85rem] font-semibold hover:bg-grey-100">
                Cancel
            </button>
        </Dialog>
    );
}