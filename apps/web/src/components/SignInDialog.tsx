import { type FormEvent, useEffect, useRef, useState } from "react";
import { ApiError, api } from "../api/client.ts";
import { setToken } from "../api/session.ts";
import { errorText } from "../i18n/errors.ts";
import { useMessages } from "../i18n/index.ts";

export function SignInDialog({ onClose }: { onClose: () => void }) {
  const m = useMessages();
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setChecking(true);
    setError(null);
    try {
      await api.checkToken(value.trim());
      setToken(value.trim());
      onClose();
    } catch (problem) {
      const wrong = problem instanceof ApiError && problem.status === 401;
      setError(wrong ? m.signIn.wrongToken : errorText(problem, m));
      setChecking(false);
    }
  }

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="sign-in-title" onCancel={onClose}>
      <form onSubmit={submit}>
        <h2 id="sign-in-title">{m.signIn.title}</h2>
        <p className="muted">{m.signIn.explanation}</p>
        <label className="field">
          <span>{m.signIn.token}</span>
          <input type="password" autoComplete="current-password" required autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="button" onClick={onClose}>{m.cancel}</button>
          <button type="submit" className="button primary" disabled={checking}>{m.signIn.submit}</button>
        </div>
      </form>
    </dialog>
  );
}
