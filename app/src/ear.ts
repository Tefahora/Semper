/** Runs beside the page, where the sound comes in: hands it over in pieces of about 50 ms. */
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void;

const PIECE = 768;

class Ear extends AudioWorkletProcessor {
  private piece = new Float32Array(PIECE);
  private filled = 0;

  process([input]: Float32Array[][]): boolean {
    const sound = input?.[0];
    if (!sound) return true;
    this.piece.set(sound, this.filled);
    this.filled += sound.length;
    if (this.filled >= PIECE) {
      this.port.postMessage(this.piece, [this.piece.buffer]);
      this.piece = new Float32Array(PIECE);
      this.filled = 0;
    }
    return true;
  }
}
registerProcessor("ear", Ear);
