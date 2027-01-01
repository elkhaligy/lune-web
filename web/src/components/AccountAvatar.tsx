import { UserRound } from 'lucide-react'
import type { AccountUser } from '@/models/auth'

/** The signed-in picture or initial, or a plain person when signed out. */
export function AccountAvatar({ user, sizeClass }: { user: AccountUser | null; sizeClass: string }) {
  if (user?.image) {
    return (
      <img
        src={user.image}
        alt=""
        referrerPolicy="no-referrer"
        className={`${sizeClass} shrink-0 rounded-full object-cover`}
      />
    )
  }
  return (
    <span
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-white/16 text-xs font-bold text-white`}
    >
      {user ? user.name.trim().charAt(0).toUpperCase() : <UserRound className="h-3.5 w-3.5" />}
    </span>
  )
}
