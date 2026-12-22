interface CommentSectionProps {
  videoId: string;
}

export function CommentSection({ videoId }: CommentSectionProps) {
  return (
    <section data-video-id={videoId} aria-label="Comments">
      <p>Comments are unavailable.</p>
    </section>
  );
}
