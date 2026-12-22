/**
 * Regla de teléfono del backend (`src/kernel/phone.ts`): solo se rechaza lo que no puede ser un
 * teléfono, es decir menos de 7 dígitos o un carácter de control. Todo lo demás se envía tal cual
 * y es el backend el que decide si el número resuelve a la región: si no resuelve, la jugada se
 * guarda igual y queda marcada como no enviable para corregirla después.
 */
const MIN_PHONE_DIGITS = 7;
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

export const PHONE_ERROR = `WhatsApp inválido (${MIN_PHONE_DIGITS} dígitos como mínimo)`;

export const isTypedPhoneValid = (value) => {
  const raw = String(value ?? '').trim();
  return !CONTROL_CHARS.test(raw) && raw.replace(/\D/g, '').length >= MIN_PHONE_DIGITS;
};

/** Lo que se puede escribir en un campo de teléfono: dígitos, "+", paréntesis, guiones y espacios. */
export const phoneInput = (value) => value.replace(/[^\d+()\-\s]/g, '');
