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

export function CustomVideoPlayer({ video }: CustomVideoPlayerProps) {
  return (
    <div className="grid aspect-video place-items-center rounded-2xl bg-zinc-900 text-white">
      <p>Video player unavailable for {video.title}.</p>
    </div>
  );
}
