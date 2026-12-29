import { type Role, ROLES, type SessionUser, type UserAccount } from "@plusyou/core";
import { type FormEvent, useState } from "react";
import { api } from "../api/client.ts";
import { errorText } from "../i18n/errors.ts";
import { useLanguage, useMessages } from "../i18n/index.ts";
import { Panel } from "./Panel.tsx";

function RoleOptions() {
  const m = useMessages();
  return ROLES.map((role) => <option key={role} value={role}>{m.roles[role]}</option>);
}

/** A new code. It can't be shown again, because only its hash is kept. */
function NewCode({ name, code, onClose }: { name: string; code: string; onClose: () => void }) {
  const m = useMessages();
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(m.people.invitation(window.location.origin, code)).then(() => setCopied(true), () => {});
  return (
    <div className="new-code" role="status">
      <p>{m.people.codeFor(name)}</p>
      <code>{code}</code>
      <p className="muted">{m.people.codeOnce}</p>
      <div className="row-actions">
        <button type="button" className="button" onClick={copy}>{copied ? m.people.copied : m.people.copyInvitation}</button>
        <button type="button" className="link-button" onClick={onClose}>{m.people.done}</button>
      </div>
    </div>
  );
}

/** Adds people, and sets what each may do. */
export function People({ me, users, onChanged }: { me: SessionUser; users: UserAccount[]; onChanged: () => void }) {
  const m = useMessages();
  const date = new Intl.DateTimeFormat(useLanguage(), { dateStyle: "medium" });
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("contributor");
  const [shown, setShown] = useState<{ name: string; code: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
    } catch (problem) {
      setError(errorText(problem, m, { 409: m.people.nameTaken }));
    } finally {
      setBusy(false);
    }
  }
  function add(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const { user, code } = await api.createUser({ name: name.trim(), role });
      setShown({ name: user.name, code });
      setName("");
    });
  }
  function rename(user: UserAccount) {
    const next = window.prompt(m.people.newName, user.name)?.trim();
    if (next && next !== user.name) void run(() => api.updateUser(user.id, { name: next }));
  }
  function replaceCode(user: UserAccount) {
    if (user.hasAccess && !window.confirm(m.people.confirmNewCode(user.name))) return;
    void run(async () => setShown({ name: user.name, code: (await api.newUserCode(user.id)).code }));
  }
  function revoke(user: UserAccount) {
    if (window.confirm(m.people.confirmRevoke(user.name))) void run(() => api.revokeUser(user.id));
  }

  return (
    <Panel title={m.people.title} className="people">
      <form className="panel-body add-person" onSubmit={add}>
        <label className="field"><span>{m.people.name}</span><input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">
          <span>{m.people.role}</span>
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}><RoleOptions /></select>
        </label>
        <button type="submit" className="button primary" disabled={busy}>{m.people.add}</button>
        <p className="muted">{m.people.roleHint[role]}</p>
      </form>
      {error && <p className="panel-body error" role="alert">{error}</p>}
      {shown && <NewCode key={shown.code} {...shown} onClose={() => setShown(null)} />}
      {users.length === 0 && <p className="panel-body muted">{m.people.empty}</p>}
      <ul>
        {users.map((user) => (
          <li key={user.id} className={user.hasAccess ? "person" : "person no-access"}>
            <div>
              <strong>{user.name}</strong>{user.id === me.id && ` ${m.people.you}`}
              <small className="muted">
                {!user.hasAccess ? m.people.noAccess : user.lastActiveAt ? m.people.lastActive(date.format(new Date(user.lastActiveAt))) : m.people.neverActive}
              </small>
            </div>
            <select
              aria-label={m.people.roleOf(user.name)}
              value={user.role}
              disabled={busy || user.id === me.id}
              onChange={(e) => run(() => api.updateUser(user.id, { role: e.target.value as Role }))}
            >
              <RoleOptions />
            </select>
            <div className="row-actions">
              <button type="button" className="link-button" disabled={busy} onClick={() => rename(user)}>{m.people.rename}</button>
              <button type="button" className="link-button" disabled={busy} onClick={() => replaceCode(user)}>
                {user.hasAccess ? m.people.newCode : m.people.giveAccess}
              </button>
              {user.hasAccess && user.id !== me.id && (
                <button type="button" className="link-button" disabled={busy} onClick={() => revoke(user)}>{m.people.revoke}</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
