export type Progress = { beatenLevelIds: number[]; levelId?: number };

export function loadProgress(storageKey: string): Progress {
  try {
    const progress = JSON.parse(
      localStorage.getItem(storageKey) ?? '{}',
    ) as Partial<Progress>;

    return {
      beatenLevelIds: progress.beatenLevelIds ?? [],
      levelId: progress.levelId,
    };
  } catch {
    return { beatenLevelIds: [] };
  }
}

export function saveProgress(storageKey: string, progress: Progress): void {
  localStorage.setItem(storageKey, JSON.stringify(progress));
}
