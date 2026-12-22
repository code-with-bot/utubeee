export function CommentSection({ videoId }: { videoId: string }) {
  return (
    <section aria-labelledby={`comments-${videoId}`}>
      <h2 id={`comments-${videoId}`} className="text-lg font-bold">
        Comments
      </h2>
      <p className="text-sm text-zinc-500">Comments are currently unavailable.</p>
    </section>
  );
}
