import { useState } from "react";

import { Button } from "../components";
import { useAuth } from "./AuthProvider";

/** Signs this phone out at once; the gate moves to Welcome. */
export function LogOutButton({ label }: { label: string }) {
  const { logOut } = useAuth();
  const [leaving, setLeaving] = useState(false);
  return (
    <Button
      label={label}
      variant="secondary"
      loading={leaving}
      onPress={() => {
        setLeaving(true);
        logOut().catch(() => setLeaving(false));
      }}
    />
  );
}
