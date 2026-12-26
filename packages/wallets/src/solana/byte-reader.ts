export class ByteReader {
  readonly #bytes: Uint8Array;
  #position = 0;

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
  }

  get isAtEnd(): boolean {
    return this.#position === this.#bytes.length;
  }

  byte(): number {
    const byte = this.#bytes[this.#position];
    if (byte === undefined) throw new RangeError('The bytes end too early');
    this.#position += 1;
    return byte;
  }

  bytes(length: number): Uint8Array {
    return Uint8Array.from({ length }, () => this.byte());
  }

  compactU16(): number {
    const byte = this.byte();
    return byte < 0x80 ? byte : (byte & 0x7f) | (this.compactU16() << 7);
  }

  list<Item>(read: () => Item): readonly Item[] {
    return Array.from({ length: this.compactU16() }, read);
  }
}
