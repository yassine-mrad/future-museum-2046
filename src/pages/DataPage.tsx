import { useEffect, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { useRuntime } from '../app/context';
import { requestPersistence } from '../app/runtime';
import { t } from '../i18n';
import { useStore } from '../lib/store';
import { exportBackup, importBackup } from '../storage/backup';
import { Field, PageHeader } from '../ui/primitives';
import { useExhibitions } from './ExhibitionsPage';

const fmt = (bytes: number) => (bytes > 1e9 ? `${(bytes / 1e9).toFixed(1)} Go` : `${(bytes / 1e6).toFixed(1)} Mo`);

export default function DataPage() {
  const rt = useRuntime();
  const user = useStore(rt.user);
  const records = useStore(rt.records.snapshot);
  const exhibitions = useExhibitions();
  const [name, setName] = useState(user.name);
  const [persisted, setPersisted] = useState<boolean>();
  const [usage, setUsage] = useState<{ usage?: number; quota?: number }>();
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted);
    void navigator.storage?.estimate?.().then(setUsage);
  }, [records, exhibitions]);

  const doExport = async () => {
    const blob = await exportBackup(rt.doc, rt.db);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `future-museum-2046-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const doImport = async (file: File) => {
    setError(undefined);
    setMessage(undefined);
    try {
      const r = await importBackup(file, rt.doc, rt.records);
      setMessage(t.data.importDone(r.records));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <>
      <PageHeader title={t.data.title} intro={t.data.intro} />
      <div className="wrap grid gap-12 lg:grid-cols-2">
        <section aria-labelledby="d-id" className="panel space-y-4 p-6">
          <h2 id="d-id" className="text-step-2">{t.data.identity}</h2>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const n = name.trim().slice(0, 40); if (n) void rt.updateUser({ name: n }); }}>
            <Field id="d-name" label={t.data.pseudonym}><input id="d-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <button type="submit" className="btn btn-ghost">{t.common.save}</button>
          </form>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1.5" checked={user.anonymous} onChange={(e) => void rt.updateUser({ anonymous: e.target.checked })} aria-describedby="d-anon-help" />
            <span>{t.data.anonymous}<span id="d-anon-help" className="block text-sm text-mist">{t.data.anonymousHelp}</span></span>
          </label>
        </section>

        <section aria-labelledby="d-storage" className="panel space-y-4 p-6">
          <h2 id="d-storage" className="text-step-2">{t.data.storage}</h2>
          <p>{t.data.counts(exhibitions.length, records.capsules.length, records.votes.length)}</p>
          {usage?.usage !== undefined && usage.quota !== undefined && <p className="text-sm text-mist">{t.data.usage(fmt(usage.usage), fmt(usage.quota))}</p>}
          <p className={persisted ? 'text-cyan' : 'text-amber'}>{persisted ? t.data.persisted : t.data.notPersisted}</p>
          {!persisted && <button type="button" className="btn btn-ghost" onClick={() => void requestPersistence().then((r) => setPersisted(!!r))}>{t.data.askPersist}</button>}
        </section>

        <section aria-labelledby="d-backup" className="space-y-4">
          <h2 id="d-backup" className="text-step-2">{t.data.export}</h2>
          <p className="text-mist">{t.data.exportHelp}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary" onClick={() => void doExport()}><Download aria-hidden="true" className="h-5 w-5" />{t.data.export}</button>
            <label className="btn btn-ghost cursor-pointer focus-within:outline focus-within:outline-3 focus-within:outline-cyan">
              <Upload aria-hidden="true" className="h-5 w-5" />{t.data.import}
              <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImport(f); }} />
            </label>
          </div>
          <p role="status" className="text-cyan">{message}</p>
          {error && <p role="alert" className="text-alert">{error}</p>}
        </section>

        <section aria-labelledby="d-limits" className="space-y-4">
          <h2 id="d-limits" className="text-step-2">{t.data.limits}</h2>
          <ul className="list-disc space-y-2 ps-5 text-mist">
            {t.data.limitsList.map((l) => <li key={l}>{l}</li>)}
          </ul>
          <button type="button" className="btn btn-ghost !border-alert !text-alert"
            onClick={() => { if (confirm(t.data.wipeConfirm)) void rt.wipeLocalData().then(() => location.reload()); }}>
            {t.data.wipe}
          </button>
        </section>
      </div>
    </>
  );
}
