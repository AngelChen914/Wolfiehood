/**
 * ModalContext.tsx
 *
 * Which modals are open and what each one is showing.
 *
 * Open modals are kept as a stack, because one can open on top of another: OK
 * in the item modal with no description puts the alert modal over it. Only the
 * modal on top responds to the keyboard.
 *
 * The root layout provides this, so a modal can be opened from any page.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ItemValues } from '@/model/listItem';
import type { RecommendationListDTO, TradeResult } from '@wolfie-lists/shared';

export type ModalName = 'item' | 'confirm' | 'alert' | 'trade' | 'addToList' | 'editList';

export interface ItemModalRequest {
    mode: 'create' | 'edit';
    index: number;
    itemCount: number;
    values: ItemValues;
}

export interface ConfirmRequest {
    title: string;
    message: string;
    acceptLabel?: string;
    onAccept: () => void;
}

export interface AlertRequest {
    title?: string;
    message?: string;
}

export interface TradeModalRequest {
    symbol: string;
    name: string;
    price: number | null;
    cash: number;
    held: number;
    initialSide: 'buy' | 'sell';
    onDone: (result: TradeResult) => void;
}

export interface AddToListModalRequest {
    symbol: string;
    onDone: (listId: string) => void;
}

export interface EditListModalRequest {
    list: RecommendationListDTO;
    onSaved: (list: RecommendationListDTO) => void;
}


/**
 * A DISCRIMINATED UNION: every open modal has a name, and the name tells
 * TypeScript which of the three shapes the rest of it has.
 */
type OpenModal =
    | ({ name: 'item' } & ItemModalRequest)
    | ({ name: 'confirm' } & Required<ConfirmRequest>)
    | ({ name: 'alert' } & Required<AlertRequest>)
    | ({ name: 'trade' } & TradeModalRequest)
    | ({ name: 'addToList' } & AddToListModalRequest)
    | ({ name: 'editList' } & EditListModalRequest);

interface ModalContextValue {
    itemModal: ItemModalRequest | null;
    confirmModal: Required<ConfirmRequest> | null;
    alertModal: Required<AlertRequest> | null;
    tradeModal: TradeModalRequest | null;
    addToListModal: AddToListModalRequest | null;
    editListModal: EditListModalRequest | null;
    topModal: ModalName | null;
    isAnyModalOpen: boolean;
    openItemModal: (request: ItemModalRequest) => void;
    closeItemModal: () => void;
    askConfirm: (request: ConfirmRequest) => void;
    closeConfirmModal: () => void;
    inform: (request: AlertRequest) => void;
    closeAlertModal: () => void;
    openTradeModal: (request: TradeModalRequest) => void;
    closeTradeModal: () => void;
    openAddToListModal: (request: AddToListModalRequest) => void;
    closeAddToListModal: () => void;
    openEditListModal: (request: EditListModalRequest) => void;
    closeEditListModal: () => void;
}

const ModalContext = createContext<ModalContextValue | null>(null);

export function useModals(): ModalContextValue {
    const value = useContext(ModalContext);
    if (value === null) throw new Error('useModals must be used inside a <ModalProvider>');
    return value;
}

export function ModalProvider({ children }: { children: ReactNode }) {
    // the open modals, bottom first
    const [openModals, setOpenModals] = useState<OpenModal[]>([]);

    function show(modal: OpenModal) {
        setOpenModals((previous) => [...previous.filter(({ name }) => name !== modal.name), modal]);
    }

    function hide(name: ModalName) {
        setOpenModals((previous) => previous.filter((modal) => modal.name !== name));
    }

    // while any modal is open, the body class stops the page behind it being clicked
    useEffect(() => {
        document.body.classList.toggle('modal-is-open', openModals.length > 0);
    }, [openModals]);

    // narrowing: inside each find, TypeScript knows exactly which shape it found
    const itemModal = openModals.find((modal) => modal.name === 'item') ?? null;
    const confirmModal = openModals.find((modal) => modal.name === 'confirm') ?? null;
    const alertModal = openModals.find((modal) => modal.name === 'alert') ?? null;
    const tradeModal = openModals.find((modal) => modal.name === 'trade') ?? null;
    const addToListModal = openModals.find((modal) => modal.name === 'addToList') ?? null;
    const editListModal = openModals.find((modal) => modal.name === 'editList') ?? null;
    
    const value: ModalContextValue = {
        itemModal,
        confirmModal,
        alertModal,
        tradeModal,
        addToListModal,
        editListModal,
        topModal: openModals.at(-1)?.name ?? null,
        isAnyModalOpen: openModals.length > 0,

        openItemModal: (request) => show({ ...request, name: 'item' }),
        closeItemModal: () => hide('item'),

        askConfirm: (request) => show({ ...request, name: 'confirm', acceptLabel: 'Delete' }),
        closeConfirmModal: () => hide('confirm'),

        inform: (request) => show({ ...request, name: 'alert', title: request.title ?? 'Notice', message: request.message ?? '' }),
        closeAlertModal: () => hide('alert'),

        openTradeModal: (request) => show({ ...request, name: 'trade' }),
        closeTradeModal: () => hide('trade'),

        openAddToListModal: (request) => show({ ...request, name: 'addToList' }),
        closeAddToListModal: () => hide('addToList'),

        openEditListModal: (request) => show({ ...request, name: 'editList' }),
        closeEditListModal: () => hide('editList')
    };

    return <ModalContext.Provider value={value}>{children}</ModalContext.Provider>;
}
