import { useState } from "react";

interface ModalState<T> {
  isOpen: boolean;
  item: T | null;
  open: (item: T) => void;
  close: () => void;
}

export function useModalState<T>(): ModalState<T> {
  const [isOpen, setIsOpen] = useState(false);
  const [item, setItem] = useState<T | null>(null);

  const open = (item: T) => {
    setItem(item);
    setIsOpen(true);
  };

  const close = () => {
    setIsOpen(false);
    setItem(null);
  };

  return { isOpen, item, open, close };
}
