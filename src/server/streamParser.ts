/**
 * Incrementally extracts a decoded JSON string field (e.g. `"tutorMessage"` or
 * `"stepByStepExplanation"`) from a streaming structured JSON response while
 * preserving the complete raw JSON payload for final parsing.
 */
export class JsonFieldStreamExtractor {
  private readonly fieldRegex: RegExp;
  private buffer = '';
  private fieldStartIdx = -1;
  private scanIdx = 0;
  private done = false;
  private escaping = false;

  constructor(fieldName: string) {
    const escaped = fieldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    this.fieldRegex = new RegExp(`"${escaped}"\\s*:\\s*"`);
  }

  push(chunk: string): string {
    if (!chunk) return '';
    this.buffer += chunk;
    if (this.done) return '';

    if (this.fieldStartIdx === -1) {
      const match = this.fieldRegex.exec(this.buffer);
      if (!match) return '';
      this.fieldStartIdx = match.index + match[0].length;
      this.scanIdx = this.fieldStartIdx;
    }

    let delta = '';
    while (this.scanIdx < this.buffer.length) {
      const ch = this.buffer[this.scanIdx];
      this.scanIdx += 1;

      if (this.escaping) {
        this.escaping = false;
        if (ch === 'n') delta += '\n';
        else if (ch === 't') delta += '\t';
        else if (ch === 'r') delta += '\r';
        else if (ch === '"' || ch === '\\' || ch === '/') delta += ch;
        else delta += ch;
        continue;
      }

      if (ch === '\\') {
        this.escaping = true;
        continue;
      }

      if (ch === '"') {
        this.done = true;
        break;
      }

      delta += ch;
    }

    return delta;
  }

  getFullRawJson(): string {
    return this.buffer;
  }
}

export class TutorMessageStreamExtractor extends JsonFieldStreamExtractor {
  constructor() {
    super('tutorMessage');
  }
}
