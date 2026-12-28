import { errorText } from "../i18n/errors.ts";
import { useMessages } from "../i18n/index.ts";

export function Problem({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const m = useMessages();
  return (
    <div className="empty" role="alert">
      <p>{errorText(error, m)}</p>
      <button type="button" className="button" onClick={onRetry}>{m.tryAgain}</button>
    </div>
  );
}
