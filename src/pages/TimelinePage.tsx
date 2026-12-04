import { COLLECTIONS } from '../content/collections';
import { t } from '../i18n';
import { PageHeader } from '../ui/primitives';
import { Timeline } from '../ui/Timeline';

export default function TimelinePage() {
  return (
    <>
      <PageHeader title={t.timeline.title} intro={t.timeline.intro} />
      <section className="wrap" aria-label={t.timeline.title}>
        <Timeline withFilters initialYear={2015} collections={COLLECTIONS} />
      </section>
    </>
  );
}
