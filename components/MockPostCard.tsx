import type { MockPost } from "@/lib/types";
import { compactNumberHi } from "@/lib/format";
import { Heart, Repeat2, MessageCircle } from "lucide-react";

interface Props {
  post: MockPost;
}

/**
 * Avatar generated locally from a seeded gradient + initials. Deterministic
 * per username, no external request needed.
 */
function avatarGradient(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const hue1 = Math.abs(h) % 360;
  const hue2 = (hue1 + 60 + (Math.abs(h >> 5) % 100)) % 360;
  return `linear-gradient(135deg, hsl(${hue1} 70% 55%) 0%, hsl(${hue2} 70% 45%) 100%)`;
}

function initialsFrom(username: string): string {
  const parts = username.replace(/[_\-.]/g, " ").split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0]?.toUpperCase() ?? "?";
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function MockPostCard({ post }: Props) {
  return (
    <article className="rounded-2xl bg-card border border-border p-4 relative shadow-sm">
      <div className="flex items-center gap-3 mb-3">
        <div
          className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-semibold text-white shadow-inner shrink-0"
          style={{ background: avatarGradient(post.avatar_seed) }}
          aria-hidden
        >
          {initialsFrom(post.username)}
        </div>
        <div className="flex flex-col min-w-0 flex-1">
          <span className="text-[13px] font-semibold truncate">@{post.username}</span>
          <span className="text-[10px] text-muted-foreground" lang="hi">अभी पोस्ट किया</span>
        </div>
        {/* Demo badge - prominent and non-toggleable */}
        <span
          className="inline-flex items-center justify-center rounded-full bg-destructive/10 text-destructive px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider border border-destructive/25"
          aria-label="demo post"
          lang="hi"
        >
          डेमो
        </span>
      </div>
      <p className="text-[13.5px] leading-relaxed text-foreground/95 font-devanagari" lang="hi">
        {post.caption_hi}
      </p>
      <div className="mt-3 pt-3 border-t border-border/40 flex items-center gap-5 text-muted-foreground">
        <div className="flex items-center gap-1.5 text-[11.5px]">
          <Heart className="h-3.5 w-3.5" aria-hidden />
          <span className="tabular-nums">{compactNumberHi(post.likes)}</span>
        </div>
        <div className="flex items-center gap-1.5 text-[11.5px]">
          <Repeat2 className="h-3.5 w-3.5" aria-hidden />
          <span className="tabular-nums">{compactNumberHi(post.shares)}</span>
        </div>
        <div className="flex items-center gap-1.5 text-[11.5px]">
          <MessageCircle className="h-3.5 w-3.5" aria-hidden />
          <span className="tabular-nums">{compactNumberHi(post.comments)}</span>
        </div>
      </div>
    </article>
  );
}
