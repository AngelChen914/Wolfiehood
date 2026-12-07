/**
 * ModalLayer.tsx
 *
 * Renders whichever modals are open. The confirm and alert modals can open
 * from any page, so the root layout renders them once. The item modal edits
 * the open list, so it only exists inside CurrentListProvider (ItemModalHost).
 */
import AlertModal from './AlertModal';
import ConfirmModal from './ConfirmModal';
import TradeModal from './TradeModal';
import AddToListModal from './AddToListModal';
import EditListModal from './EditListModal';

/** the two modals that can be shown from any page */
export default function ModalLayer() {
    return (
        <>
            <TradeModal />
            <AddToListModal />
            <EditListModal />
            <ConfirmModal />
            <AlertModal />
        </>
    );
}
