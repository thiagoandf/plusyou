import { type FormEvent, useEffect, useRef, useState } from "react";
import { ApiError, api } from "../api/client.ts";
import { setToken } from "../api/session.ts";

export function SignInDialog({ onClose }: { onClose: () => void }) {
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
      setError(wrong ? "That token isn't right. Check it and try again." : (problem as Error).message);
      setChecking(false);
    }
  }

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="sign-in-title" onCancel={onClose}>
      <form onSubmit={submit}>
        <h2 id="sign-in-title">Sign in to edit</h2>
        <p className="muted">Anyone can read the recipes. Adding or changing them needs your edit token.</p>
        <label className="field">
          <span>Edit token</span>
          <input type="password" autoComplete="current-password" required autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="button primary" disabled={checking}>Sign in</button>
        </div>
      </form>
    </dialog>
  );
}
