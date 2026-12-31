import React, { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';

/** מוצג בכל המסכים כשעדכון לא אושר בענן, כדי שכישלון שמירה לא יעבור בשקט. */
const UnsavedBanner: React.FC = () => {
  const { unsavedCount, retryUnsaved, discardUnsaved } = useApp();
  const [busy, setBusy] = useState(false);
  if (!unsavedCount) return null;
  const run = async (action: () => Promise<void>) => { setBusy(true); try { await action(); } finally { setBusy(false); } };
  return <div role="alert" className="shrink-0 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-red-700 px-14 py-2 text-sm font-bold text-white">
    <span className="flex items-center gap-1.5"><TriangleAlert size={17} />{unsavedCount === 1 ? 'עדכון אחד עדיין לא נשמר' : `${unsavedCount} עדכונים עדיין לא נשמרו`} בענן. המערכת מנסה שוב לבד.</span>
    <button type="button" disabled={busy} onClick={() => void run(retryUnsaved)} className="rounded-lg bg-white px-3 py-1 text-red-800 disabled:opacity-60">{busy ? 'שומר…' : 'לנסות עכשיו'}</button>
    <button type="button" disabled={busy} onClick={() => { if (confirm('לוותר על העדכונים שלא נשמרו ולהציג את מה ששמור בענן?')) void run(discardUnsaved); }} className="underline disabled:opacity-60">ביטול העדכונים</button>
  </div>;
};
export default UnsavedBanner;
