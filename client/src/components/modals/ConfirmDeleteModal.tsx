import Dialog from '@/components/Dialog';
import Form from '@/components/Form';

export default function ConfirmDeleteCommentModal({ hasReplies, onConfirm, onClose }: {
    hasReplies: boolean;
    onConfirm: () => Promise<void>;
    onClose: () => void;
}) {
    return (
        <Dialog title="Delete comment?" onClose={onClose}>
            <p className="m-0 text-[0.9rem]">
                {hasReplies ? 'This comment and its replies will be deleted for good.' : 'This comment will be deleted for good.'}
            </p>
            <Form id="delete-comment-form" onSubmit={onConfirm}>
                <Form.Error />
                <Form.Submit pendingLabel="Deleting">Delete</Form.Submit>
            </Form>
            <button type="button" onClick={onClose}
                    className="rounded-control border border-grey-500 bg-sbu-white px-5 py-2 text-[0.85rem] font-semibold hover:bg-grey-100">
                Cancel
            </button>
        </Dialog>
    );
}