import { Dispatch, SetStateAction, ChangeEvent } from "react";

export type FormElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
export type FormChangeEvent = ChangeEvent<FormElement>;

export interface CreateHandleChangeOptions<T> {
  /** Field-field yang otomatis hanya menerima angka (replace \D/g) */
  numericFields?: (keyof T | string)[];

  /** Callback yang dijalankan setiap ada perubahan (misal: reset error/sukses) */
  afterChange?: (name: string, value: any, event: FormChangeEvent) => void;

  /** Custom handler jika ada field dengan logic khusus (misal array checkbox atau format tertentu) */
  customSanitizers?: Partial<
    Record<keyof T | string, (val: any, event: FormChangeEvent, prevForm: T) => any>
  >;
}

/**
 * Sanitasi email sesuai standar yang diterima validasi Laravel:
 * - Hapus semua spasi
 * - Huruf kecil (lowercase)
 * - Maksimal 254 karakter (RFC 5321)
 */
export function sanitizeEmail(email: string): string {
  if (!email || typeof email !== "string") return "";
  return email.replace(/\s/g, "").toLowerCase().slice(0, 254);
}

/**
 * Validasi email sesuai aturan validasi email Laravel (RFC 5321/5322 & filter_var):
 * - Memiliki local-part dan domain
 * - TLD minimal 2 karakter
 * - Tidak memiliki titik berturut-turut (..)
 * - Maksimal 254 karakter
 */
export function isValidLaravelEmail(email: string): boolean {
  if (!email || typeof email !== "string") return false;
  const trimmed = email.trim();
  if (trimmed.length === 0 || trimmed.length > 254) return false;
  if (trimmed.includes("..")) return false;
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(trimmed);
}

/**
 * Sanitasi username:
 * - Hapus karakter selain huruf (a-z, A-Z), angka (0-9), dan underscore (_)
 * - Maksimal 50 karakter
 */
export function sanitizeUsername(username: string): string {
  if (!username || typeof username !== "string") return "";
  return username.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 50);
}

/**
 * Validasi username:
 * - Hanya huruf, angka, dan underscore
 * - Panjang 3 sampai 50 karakter
 */
export function isValidUsername(username: string): boolean {
  if (!username || typeof username !== "string") return false;
  return /^[a-zA-Z0-9_]{3,50}$/.test(username.trim());
}

export interface FormActionResult {
  success: boolean;
  message?: string;
  errors?: Record<string, string>;
}

/**
 * Ekstrak validation error dari response backend (misal Laravel 422) ke format Record<field, message>
 */
export function extractBackendErrors(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  error: any,
  defaultMessage = "Terjadi kesalahan. Silakan periksa kembali input Anda.",
  fieldMap?: Record<string, string>
): FormActionResult {
  const resData = error?.response?.data;
  const backendErrors: Record<string, string> = {};

  if (resData?.errors && typeof resData.errors === "object") {
    for (const [key, val] of Object.entries(resData.errors)) {
      const mappedKey = fieldMap?.[key] || key;
      if (Array.isArray(val) && val.length > 0) {
        backendErrors[mappedKey] = val[0] as string;
      } else if (typeof val === "string") {
        backendErrors[mappedKey] = val;
      }
    }
  }

  const message =
    resData?.message || Object.values(backendErrors)[0] || defaultMessage;

  return {
    success: false,
    message,
    errors: backendErrors,
  };
}

/**
 * Utility untuk membuat handleChange standar, typesafe & DRY di form React
 */
export function createHandleChange<T>(
  setForm: Dispatch<SetStateAction<T>>,
  options?: CreateHandleChangeOptions<NonNullable<T>>
) {
  return (e: FormChangeEvent) => {
    const target = e.target as HTMLInputElement;
    const { name, type, value } = target;

    let finalValue: any = value;

    // 1. Handle Checkbox Boolean
    if (type === "checkbox" && !options?.customSanitizers?.[name as keyof NonNullable<T>]) {
      finalValue = target.checked;
    }
    // 2. Handle Telepon / Numeric Fields (Hanya angka, maksimal 14 digit)
    else if (type === "tel" || options?.numericFields?.includes(name as keyof NonNullable<T>)) {
      finalValue = value.replace(/\D/g, "").slice(0, 14);
    }
    // 3. Handle Email Fields (Hapus spasi, lowercase, max 254 karakter)
    else if (type === "email" || name === "email") {
      finalValue = sanitizeEmail(value);
    }
    // 4. Handle Username Fields (Hapus karakter non-alfanumerik/underscore, max 50 karakter)
    else if (name === "username") {
      finalValue = sanitizeUsername(value);
    }
    // 5. Handle Type Number
    else if (type === "number") {
      finalValue = value === "" ? "" : Number(value);
    }

    // 4. Handle Custom Sanitizer (jika ada)
    const customSanitizer = options?.customSanitizers?.[name as keyof NonNullable<T>];
    if (customSanitizer) {
      setForm((prev) => {
        if (!prev) return prev;
        const transformedValue = customSanitizer(finalValue, e, prev as NonNullable<T>);
        const updated = { ...prev, [name]: transformedValue } as T;
        options?.afterChange?.(name, transformedValue, e);
        return updated;
      });
      return;
    }

    // Update state form
    setForm((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [name]: finalValue,
      } as T;
    });

    // Jalankan side-effect (misal clear error)
    options?.afterChange?.(name, finalValue, e);
  };
}
