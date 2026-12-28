export function Problem({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="empty" role="alert">
      <p>{error.message}</p>
      <button type="button" className="button" onClick={onRetry}>Try again</button>
    </div>
  );
}
