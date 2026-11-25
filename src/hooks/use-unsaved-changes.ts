import { useRef, useState } from "react";

export function useUnsavedChanges({
  dirty,
  busy,
  onClose,
}: {
  dirty: boolean;
  busy: () => boolean;
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const returnTarget = useRef<HTMLElement | null>(null);

  function requestClose() {
    if (busy()) return;
    if (dirty) {
      returnTarget.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setConfirming(true);
    } else onClose();
  }

  function discardChanges() {
    if (busy()) return;
    setConfirming(false);
    onClose();
  }

  return {
    requestClose,
    dialogProps: {
      open: confirming,
      onOpenChange: setConfirming,
      onDiscard: discardChanges,
      returnTarget,
    },
  };
}
