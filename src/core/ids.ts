let counter = 0;

/** Id univoco breve per righe, pezzi e progetti. */
export function newId(): string {
  counter = (counter + 1) % 1_000_000;
  return Date.now().toString(36) + '-' + counter.toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36);
}
