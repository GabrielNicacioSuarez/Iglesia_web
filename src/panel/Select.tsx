import * as S from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";

export type Option = { value: string; label: string; hint?: string };

// Radix no admite el valor vacío, así que se usa un marcador interno.
const NONE = "__ninguno";

export default function Select({ value, onChange, options, label, disabled }: {
  value: string; onChange: (v: string) => void; options: Option[]; label: string; disabled?: boolean;
}) {
  return (
    <S.Root value={value || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)} disabled={disabled}>
      <S.Trigger className="dd-trigger" aria-label={label}>
        <S.Value />
        <S.Icon><ChevronDown size={16} /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content className="dd-menu" position="popper" sideOffset={6}>
          <S.Viewport>
            {options.map((o) => (
              <S.Item key={o.value || NONE} value={o.value || NONE} className="dd-item">
                <span>
                  <S.ItemText>{o.label}</S.ItemText>
                  {o.hint && <small>{o.hint}</small>}
                </span>
                <S.ItemIndicator><Check size={15} /></S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
