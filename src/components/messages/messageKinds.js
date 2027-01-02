/** Los tres mensajes de la pantalla «Mensajes» y las partes de cada uno (`key` = el texto que se guarda). */
export const MESSAGES = [
  {
    id: 'win',
    title: 'Gana',
    when: 'Se manda a quien tiene una sola apuesta en la pelea y la gana.',
    parts: [{ key: 'win', title: 'El mensaje' }],
  },
  {
    id: 'loss',
    title: 'Pierde',
    when: 'Se manda a quien tiene una sola apuesta en la pelea y la pierde.',
    parts: [{ key: 'loss', title: 'El mensaje' }],
  },
  {
    id: 'many',
    title: 'Varias apuestas',
    when: 'Se manda a quien tiene dos o más apuestas en la pelea, del mismo lado o de los dos.',
    note: 'El renglón se repite por cada apuesta.',
    parts: [
      { key: 'many', title: 'El mensaje' },
      { key: 'lineWin', title: 'Renglón si ganó', line: true },
      { key: 'lineLoss', title: 'Renglón si perdió', line: true },
    ],
  },
];
