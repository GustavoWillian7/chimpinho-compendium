import { Icon } from './Icon';
import { useState } from 'react';
import { t } from '../lib/strings';
import { Button } from './Button';

export const inputClass =
  'min-h-11 w-full rounded-panel border border-gray/40 bg-black px-3 py-2 text-white focus:border-yellow';

/** Título grande da página de um item, com ✎ para renomear. */
export function TitleEditor({
  title,
  onSave,
  renameLabel,
  inputLabel,
}: {
  title: string;
  onSave: (v: string) => void;
  renameLabel: string;
  inputLabel: string;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  if (!editing) {
    return (
      <div className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 font-topic text-4xl tracking-wide break-words text-red uppercase">
          {title}
        </h1>
        <button
          type="button"
          aria-label={renameLabel}
          onClick={() => {
            setValue(title);
            setEditing(true);
          }}
          className="min-h-11 min-w-11 text-gray hover:text-yellow"
        >
          <Icon name="edit" />
        </button>
      </div>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) {
          onSave(value.trim());
          setEditing(false);
        }
      }}
      className="flex gap-2"
    >
      <input
        autoFocus
        aria-label={inputLabel}
        value={value}
        maxLength={255}
        onChange={(e) => setValue(e.target.value)}
        className={`${inputClass} min-w-0 flex-1`}
      />
      <Button type="submit">{t.save}</Button>
      <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
        {t.cancel}
      </Button>
    </form>
  );
}
