import Alert from '@mui/material/Alert';

/** Aviso, sin impedir nada: puede ser a propósito, pero casi siempre es la misma pelea cargada dos veces. */
export default function FightNumberTaken({ fightNumber, when }) {
  return (
    <Alert severity="warning" variant="outlined" data-testid="fight-number-taken" sx={{ mt: 2 }}>
      Ya hay otra Pelea {fightNumber} {when}. Comprueba que no sea esta misma antes de guardar.
    </Alert>
  );
}
