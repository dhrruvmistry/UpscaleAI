import { useId } from "react";

type Props = { label: string; options: { id: string; name: string }[]; value: string; onChange: (id: string) => void; disabled?: boolean };

export function Choice({ label, options, value, onChange, disabled }: Props) {
  const group = useId();
  return (
    <fieldset className="choice" disabled={disabled}>
      <legend>{label}</legend>
      <div>
        {options.map((o) => (
          <label key={o.id}>
            <input type="radio" name={group} checked={o.id === value} onChange={() => onChange(o.id)} />
            <span>{o.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
