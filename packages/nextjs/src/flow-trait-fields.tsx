'use client';

// The fields of a Tenant's Traits, under those of the way itself. They work without their script,
// which says what is wrong before the form is sent: the forms of a flow are `noValidate` once it
// has taken over, and a date that is half typed would otherwise be sent as none.
import type { TraitField } from '@katipwork/auth-engine-core';
import { useId, useRef, useState, useSyncExternalStore, type ComponentProps } from 'react';
import { FieldError } from './field-error.js';
import './code-sign-in.css';
import './second-step.css';
import './flow-traits.css';

/** What was wrong with one of the fields the last time. */
export type Refused = { name: string; message: string } | undefined;

export interface TraitsProps {
  fields?: TraitField[] | undefined;
  refused?: Refused;
}

type Control = HTMLInputElement | HTMLSelectElement;

function wrongWith(control: Control, field: TraitField): string | undefined {
  const { validity, value } = control;
  const { control: drawn, invalid } = field;
  // Something typed that the browser cannot read leaves the value empty, but not missing.
  if (validity.valueMissing && !validity.badInput) return invalid.empty;
  // As JSON Schema counts them, where an input would count an emoji twice.
  const most = drawn.kind === 'input' ? drawn.maxCharacters : undefined;
  if (validity.tooShort || (most !== undefined && [...value].length > most)) return invalid.wrong;
  return validity.valid ? undefined : (invalid.other ?? invalid.wrong);
}

const never = () => () => {};
/** Whether the script has taken over. */
const useReady = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

// A phone or a tablet opens its picker of itself where a date is pressed.
const opensByItself = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches;

// The keys beside those of single signs that write or step a part of a date.
const steps = ['ArrowUp', 'PageUp', 'PageDown', 'Home', 'End'];

/**
 * A date that is picked and not typed: the browser's picker gives the right year whatever the
 * calendar of the device. Where that picker cannot be opened from a script, it is typed.
 */
function DateInput({ onEmptied, ...shared }: ComponentProps<'input'> & { onEmptied: () => void }) {
  const broken = useRef(false);
  const canPick = (input: HTMLInputElement) =>
    !broken.current && typeof input.showPicker === 'function';
  const open = (input: HTMLInputElement) => {
    try {
      input.showPicker();
    } catch {
      broken.current = true;
    }
  };
  return (
    <input
      {...shared}
      type="date"
      onClick={(event) => {
        const input = event.currentTarget;
        if (!canPick(input) || opensByItself()) return;
        // So that the sign of a date field does not open it a second time.
        event.preventDefault();
        open(input);
      }}
      onKeyDown={(event) => {
        const input = event.currentTarget;
        const { key, ctrlKey, metaKey, altKey } = event;
        // The shortcuts of the browser are its own.
        if (ctrlKey || metaKey || !canPick(input)) return;
        if (key === 'Enter' || key === ' ' || key === 'ArrowDown') {
          // Enter does not send the form from here.
          event.preventDefault();
          if (!event.repeat) open(input);
        } else if (key === 'Backspace' || key === 'Delete') {
          // Of itself this would empty one part of the date.
          event.preventDefault();
          if (input.required) return;
          input.value = '';
          onEmptied();
        } else if (!altKey && (key.length === 1 || steps.includes(key))) {
          event.preventDefault();
        }
      }}
    />
  );
}

/** What is said of each field, and the check of them when the form is sent. */
export function useTraitChecks({ fields = [], refused }: TraitsProps) {
  // Once a field is checked or typed over, what auth-engine said of it is gone.
  const [said, setSaid] = useState<Record<string, string | undefined>>({});
  return {
    fields,
    refused: refused?.name,
    of: (name: string) =>
      Object.hasOwn(said, name) ? said[name] : refused?.name === name ? refused.message : undefined,
    typed: (name: string) => setSaid((all) => ({ ...all, [name]: undefined })),
    /** Says what is wrong, and gives back the first field that it is wrong with. */
    check(form: HTMLFormElement): Control | undefined {
      let first: Control | undefined;
      const all: Record<string, string | undefined> = {};
      for (const field of fields) {
        const control = form.elements.namedItem(field.name) as Control;
        all[field.name] = wrongWith(control, field);
        if (all[field.name]) first ??= control;
      }
      setSaid(all);
      return first;
    },
  };
}

export function TraitFields({ checks }: { checks: ReturnType<typeof useTraitChecks> }) {
  const id = useId();
  const ready = useReady();
  // The button of a date needs the script, so it is drawn once that has taken over.
  const clear = (ownId: string, name: string) => {
    const input = document.getElementById(ownId) as HTMLInputElement;
    input.value = '';
    checks.typed(name);
    // A phone would open its picker.
    if (!opensByItself()) input.focus();
  };
  return checks.fields.map((field, at) => {
    const { name, label, required, description, hint, control, value, clearLabel } = field;
    const ownId = `${id}${at}`;
    const error = checks.of(name);
    const described = [
      hint && `${ownId}hint`,
      description && `${ownId}description`,
      error && `${ownId}error`,
    ]
      .filter(Boolean)
      .join(' ');
    const shared = {
      id: ownId,
      name,
      required,
      autoFocus: checks.refused === name,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': described || undefined,
      onChange: () => checks.typed(name),
    };
    return (
      // `ae-trait` also says of the form that some of its fields may be left empty.
      <div className="ae-field ae-trait" key={name}>
        {control.kind === 'checkbox' ? (
          <label className="ae-check">
            <input type="checkbox" {...shared} defaultChecked={value === 'on'} />
            <span>{label}</span>
          </label>
        ) : (
          <>
            <label id={`${ownId}label`} htmlFor={ownId}>
              {label}
            </label>
            {control.kind === 'select' ? (
              <select {...shared} defaultValue={value}>
                {/* Nothing is chosen for the person. */}
                <option value="" />
                {control.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : control.type === 'date' ? (
              <DateInput
                {...shared}
                defaultValue={value}
                max={control.max}
                onEmptied={() => checks.typed(name)}
              />
            ) : (
              <input
                {...shared}
                type={control.type}
                defaultValue={value}
                min={control.min}
                max={control.max}
                step={control.step}
                minLength={control.minLength}
                pattern={control.pattern}
              />
            )}
          </>
        )}
        {hint ? (
          <span className="ae-hint" id={`${ownId}hint`}>
            {hint}
          </span>
        ) : null}
        {description ? (
          <span className="ae-hint" id={`${ownId}description`}>
            {description}
          </span>
        ) : null}
        <FieldError id={`${ownId}error`}>{error}</FieldError>
        {clearLabel && ready ? (
          <button
            type="button"
            className="ae-link ae-clear"
            id={`${ownId}clear`}
            // Named with its field, since each date has one.
            aria-labelledby={`${ownId}clear ${ownId}label`}
            onClick={() => clear(ownId, name)}
          >
            {clearLabel}
          </button>
        ) : null}
      </div>
    );
  });
}
