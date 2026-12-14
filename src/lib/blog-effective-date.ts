// These posts were prepared together before their scheduled releases.
// Correct only the original import timestamp. Preserve all subsequent edits.
const preparedAt = Date.parse("2026-08-27T15:13:27.445Z");
const releases = new Map<string, string>([
  ["how-children-build-playable-game-with-ai", "2026-09-01T12:00:00.000Z"],
  ["what-to-bring-kids-playroom-bangna", "2026-09-01T00:00:00.000Z"],
  ["creative-activities-kids-without-structured-classes", "2026-08-31T12:00:00.000Z"],
  ["practical-after-school-routine-bangna", "2026-08-31T00:00:00.000Z"],
  ["indoor-playground-or-creative-class-mega-bangna", "2026-08-30T12:00:00.000Z"],
  ["homework-support-not-private-tutoring-after-school", "2026-08-30T00:00:00.000Z"],
  ["after-school-care-or-tutoring-bangna", "2026-08-29T12:00:00.000Z"],
  ["kids-coding-trial-siamese-cat-creative-club", "2026-08-29T00:00:00.000Z"],
  ["can-six-year-old-learn-coding-with-ai", "2026-08-28T12:00:00.000Z"],
  ["coding-robotics-lego-classes-kids-mega-bangna", "2026-08-28T00:00:00.000Z"],
]);

export function blogEffectiveDate(post: {
  slug: string;
  updatedAt: Date;
  publishedAt: Date | null;
}): Date {
  if (
    post.publishedAt &&
    post.updatedAt.getTime() === preparedAt &&
    releases.get(post.slug) === post.publishedAt.toISOString()
  ) {
    return post.publishedAt;
  }
  return post.updatedAt;
}
