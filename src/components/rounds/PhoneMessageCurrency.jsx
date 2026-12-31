import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { currencyOf, dollarBettors } from '@/utils/messageCurrency';
import BottomSheet, { DoneButton } from './BottomSheet';
import { MessageCurrencyPicker } from './MessageCurrency';
import { LINK_BUTTON, TOUCH_CONTROLS } from './phoneStyles';

/** En qué moneda salen hoy los mensajes; null = no todos en la misma. */
function sharedCurrency(request) {
  const all = new Set(dollarBettors(request).map((person) => currencyOf(request, person.id)));
  if (request.bettors.some((bettor) => bettor.currency === 'CUP')) all.add(request.currency);
  return all.size === 1 ? [...all][0] : null;
}

/**
 * La moneda de los mensajes en el teléfono: un botón que la dice y abre la hoja para cambiarla. Sin apuestas en
 * dólares no hay nada que elegir.
 */
export default function PhoneMessageCurrency({ request, disabled, onChooseCurrency, onEditRate }) {
  const [choosing, setChoosing] = useState(false);
  if (dollarBettors(request).length === 0) return null;
  const currency = sharedCurrency(request);

  return (
    <>
      <Button disabled={disabled} onClick={() => setChoosing(true)} sx={{ ...LINK_BUTTON, px: 1 }}>
        {currency ? `En ${currency}` : 'En varias monedas'} · Cambiar
      </Button>
      {choosing && (
        <BottomSheet title="Moneda de los mensajes" onClose={() => setChoosing(false)} actions={<DoneButton onClick={() => setChoosing(false)} />}>
          <Box sx={TOUCH_CONTROLS}>
            <MessageCurrencyPicker bare request={request} disabled={disabled} onChoose={onChooseCurrency} onEditRate={onEditRate} />
          </Box>
        </BottomSheet>
      )}
    </>
  );
}
