import BettorDialog from '@/components/bettors/BettorDialog';
import ConfirmDialog from '@/components/common/ConfirmDialog';

/** Las preguntas que puede abrir el formulario de una pelea, iguales en computadora y en el teléfono. */
export default function FormDialogs({ form }) {
  const { agenda, region, replacing, answerReplace, adding, setAdding, handleBettorAdded } = form;

  return (
    <>
      <ConfirmDialog
        open={Boolean(replacing)}
        title="¿Reemplazar las filas de la lista?"
        confirmLabel="Reemplazar"
        cancelLabel="Conservar mis filas"
        onConfirm={() => answerReplace(true)}
        onCancel={() => answerReplace(false)}
      >
        Ya corregiste filas de esta lista. Si la vuelves a leer, esas correcciones se pierden.
      </ConfirmDialog>
      {agenda && (
        <BettorDialog
          open={adding.open}
          initialName={adding.typed ?? adding.name}
          regionCode={region.code}
          onClose={() => setAdding((state) => ({ ...state, open: false }))}
          onSaved={handleBettorAdded}
        />
      )}
    </>
  );
}
