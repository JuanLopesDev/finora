"use client";

import type { ComponentProps } from "react";
import { maskMoneyInput, moneyInputValue } from "@/lib/money-input";

type Props = Omit<ComponentProps<"input">, "type" | "value" | "onChange"> & {
  value: string;
  onChange: (value: string) => void;
};

export function MoneyInput({ value, onChange, ...props }: Props) {
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      placeholder="R$ 0,00"
      value={value}
      onKeyDown={(event) => {
        const input = event.currentTarget;
        if (input.selectionStart !== input.selectionEnd) return;
        let caret = input.selectionStart ?? 0;
        // Deleting beside punctuation removes the neighboring digit as well.
        if (event.key === "Backspace") {
          while (caret > 0 && /[.,]/.test(input.value[caret - 1])) caret--;
        } else if (event.key === "Delete") {
          while (caret < input.value.length && /[.,]/.test(input.value[caret]))
            caret++;
        }
        input.setSelectionRange(caret, caret);
      }}
      onChange={(event) => {
        const input = event.currentTarget;
        const raw = input.value;
        const rightDigits = raw
          .slice(input.selectionStart ?? raw.length)
          .replace(/\D/g, "").length;
        try {
          const deleting = (
            event.nativeEvent as InputEvent
          ).inputType?.startsWith("delete");
          const masked =
            deleting && /^0*$/.test(raw.replace(/\D/g, ""))
              ? ""
              : maskMoneyInput(raw);
          input.setCustomValidity("");
          input.value = masked;
          // Preserve the edited position when thousands separators are inserted.
          let caret = masked.length;
          let remaining = rightDigits;
          while (caret > 0 && remaining > 0) {
            caret--;
            if (/\d/.test(masked[caret])) remaining--;
          }
          input.setSelectionRange(caret, caret);
          onChange(masked);
        } catch (error) {
          input.value = value;
          input.setCustomValidity((error as Error).message);
          input.reportValidity();
        }
      }}
      onPaste={(event) => {
        const input = event.currentTarget;
        // A complete pasted amount accepts both 1.234,56 and 1234.56.
        if (
          input.selectionStart === 0 &&
          input.selectionEnd === input.value.length
        ) {
          event.preventDefault();
          try {
            const masked = moneyInputValue(event.clipboardData.getData("text"));
            input.setCustomValidity("");
            onChange(masked);
          } catch {
            input.setCustomValidity(
              "Valor inválido. Cole um valor como 1.234,56.",
            );
            input.reportValidity();
          }
        }
      }}
    />
  );
}
