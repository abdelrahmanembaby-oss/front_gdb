import {
    Button,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
} from "@heroui/react";

interface ConfirmationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title?: string;
    message?: string;
    itemName?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    confirmColor?: "default" | "primary" | "secondary" | "success" | "warning" | "danger";
}

export const ConfirmationModal = ({
    isOpen,
    onClose,
    onConfirm,
    title = "Confirm Deletion",
    message = "Are you sure you want to delete",
    itemName,
    confirmLabel = "Delete",
    cancelLabel = "Cancel",
    confirmColor = "danger",
}: ConfirmationModalProps) => {
    return (
        <Modal size="md" isOpen={isOpen} onClose={onClose}>
            <ModalContent className="w-full p-3">
                <ModalHeader>
                    <h3 className="text-md font-semibold">{title}</h3>
                </ModalHeader>
                <ModalBody>
                    {message}{" "}
                    {itemName && <strong>{itemName}</strong>}
                    {itemName ? "?" : "."} This action cannot be undone.
                </ModalBody>
                <ModalFooter className="justify-end gap-2">
                    <Button onPress={onClose}>{cancelLabel}</Button>
                    <Button color={confirmColor} onPress={onConfirm}>
                        {confirmLabel}
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
};

