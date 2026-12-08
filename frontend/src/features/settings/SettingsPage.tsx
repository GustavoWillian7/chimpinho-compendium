import { t } from '../../lib/strings';
import { DataSection } from './DataSection';
import { OfflineSection } from './OfflineSection';
import { SecuritySection } from './SecuritySection';

export function SettingsPage() {
  return (
    <div className="flex flex-col gap-8">
      <h1 className="font-topic text-4xl tracking-wide text-red uppercase">{t.nav.settings}</h1>
      <DataSection />
      <OfflineSection />
      <SecuritySection />
    </div>
  );
}
