import { STATE_EVENT, guardianStorage, readGuardian } from "../plush-guardian-model.mjs";

// The Cozy's own on-device companion state (outfit progress, reflections,
// comfort preferences). Re-reads when another screen saves it.
export function useGuardianState(userId) {
  const [snapshot, setSnapshot] = React.useState(() => ({ userId, state: readGuardian(guardianStorage(), userId) }));
  const state = snapshot.userId === userId ? snapshot.state : readGuardian(guardianStorage(), userId);
  React.useEffect(() => {
    const refresh = () => setSnapshot({ userId, state: readGuardian(guardianStorage(), userId) });
    refresh();
    window.addEventListener?.(STATE_EVENT, refresh);
    window.addEventListener?.("storage", refresh);
    return () => {
      window.removeEventListener?.(STATE_EVENT, refresh);
      window.removeEventListener?.("storage", refresh);
    };
  }, [userId]);
  return state;
}
