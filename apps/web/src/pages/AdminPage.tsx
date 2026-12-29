import { canManageUsers, type SessionUser } from "@plusyou/core";
import { useState } from "react";
import { api } from "../api/client.ts";
import { useUser } from "../api/session.ts";
import { ActivityLog } from "../components/ActivityLog.tsx";
import { People } from "../components/People.tsx";
import { Problem } from "../components/Problem.tsx";
import { useMessages } from "../i18n/index.ts";
import { useAsync } from "../lib/hooks.ts";

export function AdminPage() {
  const m = useMessages().people;
  const user = useUser();
  if (user && canManageUsers(user)) return <Admin me={user} />;
  return (
    <div className="empty">
      <title>{m.pageTitle}</title>
      <h1>{m.adminsOnly}</h1>
      <p>{m.adminsOnlyHint}</p>
    </div>
  );
}

function Admin({ me }: { me: SessionUser }) {
  const m = useMessages().people;
  const [version, setVersion] = useState(0);
  const users = useAsync(api.listUsers, [version]);
  if (users.error) return <Problem error={users.error} onRetry={users.retry} />;
  return (
    <div className="admin">
      <title>{m.pageTitle}</title>
      <h1>{m.pageTitle}</h1>
      {users.data && <People me={me} users={users.data} onChanged={() => setVersion((n) => n + 1)} />}
      <ActivityLog users={users.data ?? []} version={version} />
    </div>
  );
}
