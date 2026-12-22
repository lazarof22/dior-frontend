/**
 * Países del selector de teléfono. `dial` es el código que se antepone y `digits` cuántas cifras tiene el
 * número sin ese código ([mínimo, máximo]). `pattern` solo está donde el backend es más estricto que el largo
 * (`src/kernel/phone.ts`): Cuba y el plan norteamericano (+1). El orden es el de la lista en pantalla.
 */
export const COUNTRIES = [
  { code: 'CU', name: 'Cuba', dial: '53', digits: [8, 8], pattern: /^[1-9]\d{7}$/, example: '5 123 4567' },
  {
    code: 'DO',
    name: 'República Dominicana',
    dial: '1',
    digits: [10, 10],
    pattern: /^(809|829|849)[2-9]\d{6}$/,
    rule: '10 dígitos: 809, 829 o 849 y el número',
    example: '809 555 0123',
  },
  { code: 'US', name: 'EE. UU., Canadá y Puerto Rico', dial: '1', digits: [10, 10], pattern: /^[2-9]\d{2}[2-9]\d{6}$/, example: '305 555 0123' },
  { code: 'ES', name: 'España', dial: '34', digits: [9, 9], example: '612 345 678' },
  { code: 'MX', name: 'México', dial: '52', digits: [10, 10] },
  { code: 'HT', name: 'Haití', dial: '509', digits: [8, 8] },
  { code: 'VE', name: 'Venezuela', dial: '58', digits: [10, 10] },
  { code: 'CO', name: 'Colombia', dial: '57', digits: [10, 10] },
  { code: 'PA', name: 'Panamá', dial: '507', digits: [7, 8] },
  { code: 'CR', name: 'Costa Rica', dial: '506', digits: [8, 8] },
  { code: 'NI', name: 'Nicaragua', dial: '505', digits: [8, 8] },
  { code: 'HN', name: 'Honduras', dial: '504', digits: [8, 8] },
  { code: 'SV', name: 'El Salvador', dial: '503', digits: [8, 8] },
  { code: 'GT', name: 'Guatemala', dial: '502', digits: [8, 8] },
  { code: 'EC', name: 'Ecuador', dial: '593', digits: [8, 9] },
  { code: 'PE', name: 'Perú', dial: '51', digits: [8, 9] },
  { code: 'CL', name: 'Chile', dial: '56', digits: [9, 9] },
  { code: 'AR', name: 'Argentina', dial: '54', digits: [10, 11] },
  { code: 'UY', name: 'Uruguay', dial: '598', digits: [8, 8] },
  { code: 'BR', name: 'Brasil', dial: '55', digits: [10, 11] },
  { code: 'IT', name: 'Italia', dial: '39', digits: [6, 11] },
  { code: 'DE', name: 'Alemania', dial: '49', digits: [7, 11] },
  { code: 'FR', name: 'Francia', dial: '33', digits: [9, 9] },
  { code: 'PT', name: 'Portugal', dial: '351', digits: [9, 9] },
  { code: 'GB', name: 'Reino Unido', dial: '44', digits: [9, 10] },
  // Cualquier otro: el operador escribe también el código. El total es el de E.164 (8 a 15 dígitos)
  { code: 'OTHER', name: 'Otro país', dial: '', digits: [8, 15], rule: 'Escribe el código del país y el número', example: 'código y número' },
];

const BY_CODE = new Map(COUNTRIES.map((country) => [country.code, country]));
export const countryOf = (code) => BY_CODE.get(code) ?? BY_CODE.get('OTHER');
