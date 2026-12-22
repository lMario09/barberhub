import { Link } from 'react-router-dom'
import barberhubLogo from '../image/barberhub-horizontal.png'

export function Brand({ to = '/' }: { to?: string }) {
  return (
    <Link
      to={to}
      className="inline-flex shrink-0 items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
      aria-label="BarberHub — página inicial"
    >
      <img
        src={barberhubLogo}
        alt=""
        width={642}
        height={128}
        className="h-8 w-auto select-none"
        draggable={false}
      />
    </Link>
  )
}
