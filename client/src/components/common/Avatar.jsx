import { useState } from 'react';
import { avatarSrc, initials } from '../../lib/avatar.js';
import { cn } from '../../lib/utils.js';

/**
 * Renders a built-in gallery avatar id, falling back to initials when empty,
 * unknown or failed to load. A new id gets a fresh attempt automatically.
 */
export default function Avatar({ avatar, name, className }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const src = avatarSrc(avatar);
  const showImage = Boolean(src) && failedSrc !== src;
  const label = name ? `${name}'s avatar` : 'Profile avatar';

  return (
    <span
      className={cn(
        'inline-flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-[12px] font-semibold text-primary ring-1 ring-inset ring-primary/15',
        className,
      )}
    >
      {showImage ? (
        <img
          src={src}
          alt={label}
          width="96"
          height="96"
          className="size-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span role="img" aria-label={label}>
          {initials(name)}
        </span>
      )}
    </span>
  );
}
