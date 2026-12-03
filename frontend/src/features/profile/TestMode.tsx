import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button';
import { useConfirm } from '../../components/ConfirmDialog';
import { t } from '../../lib/strings';
import { discardXpTest, startXpTest } from './api';

const s = t.profile.test;

/** Temporário: serve para testar a gamificação sem sujar o XP de verdade. */
export function TestMode({ testing }: { testing: boolean }) {
  const qc = useQueryClient();
  const { confirm, dialog } = useConfirm();
  const toggle = useMutation({
    mutationFn: () => (testing ? discardXpTest() : startXpTest()),
    onSettled: () =>
      Promise.all(['progress', 'goals'].map((key) => qc.invalidateQueries({ queryKey: [key] }))),
  });

  return (
    <div className="flex flex-col items-start gap-2 border border-dashed border-gray/40 p-4">
      {dialog}
      <p className={`font-text ${testing ? 'text-yellow' : 'text-gray'}`}>
        {testing ? s.active : s.hint}
      </p>
      <Button
        variant="ghost"
        disabled={toggle.isPending}
        onClick={async () => {
          if (!testing || (await confirm(s.confirm))) toggle.mutate();
        }}
      >
        {testing ? s.discard : s.start}
      </Button>
      {toggle.isError && (
        <p role="alert" className="text-yellow">
          {t.auth.generic}
        </p>
      )}
    </div>
  );
}
