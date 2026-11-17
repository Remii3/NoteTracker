/** Keep this region mounted outside disabled/busy fields so updates are announced. */
export function ModalStatus({ message }: { message?: string }) {
  return (
    <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {message ?? ""}
    </p>
  );
}
