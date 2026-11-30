"use client";

import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type TeacherSelectOption = { value: string; label: string; disabled?: boolean };

/** Shared composition keeps labels, keyboard behavior and form values consistent. */
export function TeacherSelect({
  options, value, defaultValue, onValueChange, placeholder = "Pilih…",
  id, name, required, disabled, className, "aria-label": ariaLabel,
  "aria-describedby": describedBy,
}: {
  options: TeacherSelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  id?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
}) {
  return (
    <Select items={options} value={value}
      defaultValue={value === undefined ? (defaultValue ?? options[0]?.value) : undefined}
      name={name} required={required} disabled={disabled || options.length === 0}
      onValueChange={(next) => { if (next !== null) onValueChange?.(next); }}>
      <SelectTrigger id={id} aria-label={ariaLabel} aria-describedby={describedBy} className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} data-value={option.value} disabled={option.disabled}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
