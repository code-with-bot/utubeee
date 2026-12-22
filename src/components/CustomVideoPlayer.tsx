import type { PlanId, VideoItem } from "@/lib/types";

interface CustomVideoPlayerProps {
  video: VideoItem;
  accessible: boolean;
  userPlan: PlanId;
  initialPositionSeconds: number;
  initialCompleted: boolean;
  completionThreshold: number;
  nextVideo: VideoItem | null;
  theaterMode: boolean;
  onToggleTheater: () => void;
  onNextVideo?: () => void;
}

export function CustomVideoPlayer({
  video,
  accessible,
  initialPositionSeconds,
  initialCompleted,
  nextVideo,
  theaterMode,
  onToggleTheater,
  onNextVideo,
}: CustomVideoPlayerProps) {
  return (
    <section aria-label="Video player" className="space-y-2">
      {accessible ? (
        <video
          key={video.id}
          className="aspect-video w-full rounded-xl bg-black"
          src={video.videoUrl}
          poster={video.thumbnailUrl}
          aria-label={video.title}
          controls
          playsInline
          preload="metadata"
          onLoadedMetadata={({ currentTarget }) => {
            if (!initialCompleted && initialPositionSeconds > 0) {
              currentTarget.currentTime = initialPositionSeconds;
            }
          }}
        />
      ) : (
        <div className="grid aspect-video place-items-center rounded-xl bg-black p-4 text-center text-white">
          Upgrade your plan to watch this video.
        </div>
      )}
      <div className="flex flex-wrap gap-3 text-sm font-semibold">
        <button type="button" onClick={onToggleTheater}>
          {theaterMode ? "Exit theater mode" : "Theater mode"}
        </button>
        {nextVideo && onNextVideo && (
          <button type="button" onClick={onNextVideo}>
            Next video
          </button>
        )}
      </div>
    </section>
  );
}
