'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { jetztMs } from '@/lib/format';
import { syncLaeuft } from '@/lib/sync-laeuft';

/** Mindestabstand zwischen zwei automatischen Aktualisierungen */
const MIN_ABSTAND_MS = 15_000;

/**
 * Aktualisiert gespeicherte Daten auch beim Zurückkehren und über Mitternacht.
 * Beim Zurückkehren feuern `focus` und `visibilitychange` oft gemeinsam —
 * gedrosselt, damit der Server die Seite nicht doppelt parallel rendert.
 * Während eines manuellen Syncs aktualisiert der Sync-Knopf selbst.
 */
export function DashboardAktuell() {
  const router = useRouter();
  useEffect(() => {
    let zuletzt = jetztMs();
    const refresh = () => {
      if (document.visibilityState !== 'visible' || syncLaeuft()) return;
      const jetzt = jetztMs();
      if (jetzt - zuletzt < MIN_ABSTAND_MS) return;
      zuletzt = jetzt;
      router.refresh();
    };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router]);
  return null;
}
