import { useId, type InputHTMLAttributes } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  containerClassName?: string;
}

export function Input({
  label,
  error,
  helperText,
  id,
  containerClassName = "",
  className = "",
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className={`flex flex-col gap-1 ${containerClassName}`.trim()}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`lofi-target rounded-md border bg-surface px-3 py-2 text-foreground outline-none transition-colors focus:border-primary ${
          error ? "border-danger" : "border-border"
        } ${className}`.trim()}
        aria-invalid={Boolean(error) || undefined}
        {...rest}
      />
      {error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : (
        helperText && (
          <p className="text-xs text-foreground/70 opacity-80">
            {helperText}
          </p>
        )
      )}
    </div>
  );
}
