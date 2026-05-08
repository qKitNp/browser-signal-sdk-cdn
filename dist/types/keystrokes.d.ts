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
export declare class KeystrokeCollector {
    private readonly fields;
    private readonly pending;
    private readonly detachers;
    private lastKeyUpTime;
    watch(elementIds: string[]): () => void;
    private attach;
    private detach;
    snapshot(): Record<string, FieldData>;
    reset(): void;
}
