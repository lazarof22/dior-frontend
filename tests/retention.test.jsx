import { describe, expect, it } from 'vitest';
import { describeWhatsappError } from '@/utils/whatsappErrors';

/** Lo que cambia en el panel cuando el backend limpia fotos, mensajes trabados y peleas viejas. */

describe('un mensaje que esperó demasiado', () => {
  it('dice que pasaron 7 días sin enviarse y que se puede reenviar', () => {
    expect(describeWhatsappError('pending_expired')).toBe('Esperó 7 días sin poder enviarse: no se envió. Se puede reenviar.');
  });
});
