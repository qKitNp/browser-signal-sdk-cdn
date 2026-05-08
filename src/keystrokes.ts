export interface FieldStatistics {
  totalKeys: number;
  backspaceCount: number;
  shiftCount: number;
  spaceCount: number;
  shiftAfterSpaceCount: number;
  arrowKeyCount: number;
  deleteCount: number;
  pasteCount: number;
}

export interface KeystrokeEntry {
  press_time_ms: number;
  seek_time_ms: number;
}

export interface FieldData {
  statistics: FieldStatistics;
  sequence: KeystrokeEntry[];
}

interface FieldState extends FieldData {
  lastKeyWasSpace: boolean;
}

interface PendingKey {
  keyDownTime: number;
  seekTime: number;
}

function emptyFieldState(): FieldState {
  return {
    statistics: {
      totalKeys: 0,
      backspaceCount: 0,
      shiftCount: 0,
      spaceCount: 0,
      shiftAfterSpaceCount: 0,
      arrowKeyCount: 0,
      deleteCount: 0,
      pasteCount: 0,
    },
    sequence: [],
    lastKeyWasSpace: false,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export class KeystrokeCollector {
  private readonly fields = new Map<string, FieldState>();
  private readonly pending = new Map<string, PendingKey>();
  private readonly detachers = new Map<string, () => void>();
  private lastKeyUpTime = 0;

  watch(elementIds: string[]): () => void {
    const attached: string[] = [];
    for (const id of elementIds) {
      if (this.detachers.has(id)) continue;
      const el = document.getElementById(id);
      if (!el) {
        console.warn(`[ZovenSDK] watch_fields: element with id "${id}" not found`);
        continue;
      }
      this.attach(id, el);
      attached.push(id);
    }
    return () => {
      for (const id of attached) this.detach(id);
    };
  }

  private attach(fieldId: string, el: HTMLElement): void {
    if (!this.fields.has(fieldId)) this.fields.set(fieldId, emptyFieldState());

    const onKeyDown = (e: KeyboardEvent) => {
      const fd = this.fields.get(fieldId);
      if (!fd) return;
      const now = performance.now();
      const seek = this.lastKeyUpTime === 0 ? 0 : now - this.lastKeyUpTime;
      this.pending.set(`${fieldId}:${e.keyCode}`, {
        keyDownTime: now,
        seekTime: seek,
      });

      fd.statistics.totalKeys++;
      if (e.key === 'Backspace') fd.statistics.backspaceCount++;
      if (e.key === 'Delete') fd.statistics.deleteCount++;
      if (e.key.startsWith('Arrow')) fd.statistics.arrowKeyCount++;
      if (e.key === 'Shift') fd.statistics.shiftCount++;
      if (e.key === ' ') fd.statistics.spaceCount++;
      if (e.key === 'Shift' && fd.lastKeyWasSpace) fd.statistics.shiftAfterSpaceCount++;
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const fd = this.fields.get(fieldId);
      if (!fd) return;
      const key = `${fieldId}:${e.keyCode}`;
      const p = this.pending.get(key);
      if (!p) return;
      const now = performance.now();
      const pressTime = now - p.keyDownTime;
      this.lastKeyUpTime = now;
      fd.lastKeyWasSpace = e.key === ' ';
      this.pending.delete(key);

      fd.sequence.push({
        press_time_ms: round2(pressTime),
        seek_time_ms: round2(p.seekTime),
      });
    };

    const onPaste = () => {
      const fd = this.fields.get(fieldId);
      if (!fd) return;
      fd.statistics.pasteCount++;
    };

    el.addEventListener('keydown', onKeyDown);
    el.addEventListener('keyup', onKeyUp);
    el.addEventListener('paste', onPaste);

    this.detachers.set(fieldId, () => {
      el.removeEventListener('keydown', onKeyDown);
      el.removeEventListener('keyup', onKeyUp);
      el.removeEventListener('paste', onPaste);
    });
  }

  private detach(fieldId: string): void {
    const fn = this.detachers.get(fieldId);
    if (fn) {
      fn();
      this.detachers.delete(fieldId);
    }
  }

  snapshot(): Record<string, FieldData> {
    const out: Record<string, FieldData> = {};
    for (const [id, fd] of this.fields) {
      if (fd.statistics.totalKeys > 0 || fd.statistics.pasteCount > 0) {
        out[id] = {
          statistics: { ...fd.statistics },
          sequence: fd.sequence.slice(),
        };
      }
    }
    return out;
  }

  reset(): void {
    for (const id of this.fields.keys()) {
      this.fields.set(id, emptyFieldState());
    }
    this.pending.clear();
    this.lastKeyUpTime = 0;
  }
}
