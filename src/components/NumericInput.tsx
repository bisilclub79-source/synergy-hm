import { useEffect, useRef, useState } from 'react';

interface NumericInputProps {
  value: number | undefined | null;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

/**
 * 모바일/데스크톱 공통 숫자 전용 입력 컴포넌트.
 * - type="number" 대신 text + inputMode="numeric"을 사용해 모바일 키패드를 띄우면서도
 *   0이 지워지지 않거나 step 제한으로 2원·92원 등을 입력할 수 없는 브라우저 버그를 방지합니다.
 * - 입력 중에는 모든 숫자를 완전히 비울 수 있고, 포커스가 벗어날 때만 최소값(기본 0)으로 정리합니다.
 */
export function NumericInput({
  value,
  onChange,
  min = 0,
  max,
  placeholder,
  className,
  disabled,
  'aria-label': ariaLabel,
}: NumericInputProps) {
  const toText = (v: number | undefined | null) =>
    v === undefined || v === null || Number.isNaN(v) ? '' : String(v);

  const [text, setText] = useState<string>(() => toText(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(toText(value));
    }
  }, [value]);

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (digits === '') {
      setText('');
      onChange(min > 0 ? min : 0);
      return;
    }
    const normalized = digits.replace(/^0+(?=\d)/, '');
    let num = Number(normalized);
    if (max !== undefined && num > max) {
      num = max;
      setText(String(num));
    } else {
      setText(normalized);
    }
    onChange(num);
  };

  const handleBlur = () => {
    focusedRef.current = false;
    if (text === '') {
      const fallback = min ?? 0;
      setText(String(fallback));
      onChange(fallback);
      return;
    }
    let num = Number(text);
    if (Number.isNaN(num)) num = min ?? 0;
    if (min !== undefined && num < min) num = min;
    if (max !== undefined && num > max) num = max;
    setText(String(num));
    onChange(num);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      value={text}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={className}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={handleBlur}
      onChange={(e) => handleChange(e.target.value)}
    />
  );
}

interface OptionalNumericInputProps {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

/**
 * 비워둘 수 있는 선택 숫자 입력 컴포넌트 (예: 영양성분 기준치 %).
 */
export function OptionalNumericInput({
  value,
  onChange,
  min = 0,
  max,
  placeholder,
  className,
  disabled,
  'aria-label': ariaLabel,
}: OptionalNumericInputProps) {
  const toText = (v: number | undefined) =>
    v === undefined || Number.isNaN(v) ? '' : String(v);

  const [text, setText] = useState<string>(() => toText(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(toText(value));
    }
  }, [value]);

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (digits === '') {
      setText('');
      onChange(undefined);
      return;
    }
    const normalized = digits.replace(/^0+(?=\d)/, '');
    let num = Number(normalized);
    if (max !== undefined && num > max) {
      num = max;
      setText(String(num));
    } else {
      setText(normalized);
    }
    onChange(num);
  };

  const handleBlur = () => {
    focusedRef.current = false;
    if (text === '') {
      onChange(undefined);
      return;
    }
    let num = Number(text);
    if (Number.isNaN(num)) {
      setText('');
      onChange(undefined);
      return;
    }
    if (min !== undefined && num < min) num = min;
    if (max !== undefined && num > max) num = max;
    setText(String(num));
    onChange(num);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      value={text}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={className}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={handleBlur}
      onChange={(e) => handleChange(e.target.value)}
    />
  );
}
