/**
 * Progress through a course, measured against the course's CURRENT lessons.
 * Completed ids of lessons that were later deleted are ignored, so the percentage
 * stays correct when an instructor edits the curriculum.
 */
export function computeProgress(
  completedIds: string[],
  lessonIds: string[],
): { completed: string[]; percent: number } {
  const valid = new Set(lessonIds)
  const completed = [...new Set(completedIds)].filter((id) => valid.has(id))
  const percent =
    lessonIds.length === 0
      ? 0
      : Math.round((completed.length / lessonIds.length) * 100)
  return { completed, percent }
}
