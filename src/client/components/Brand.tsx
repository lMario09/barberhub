import { Link } from 'react-router-dom'
import barberhubIcon from '../image/barberhub-icone-transparente.png'
import barberhubLogo from '../image/barberhub-horizontal.png'

export function Brand({ to = '/' }: { to?: string }) {
  return (
    <Link
      to={to}
      className="-m-1.5 inline-flex shrink-0 items-center rounded-lg p-1.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
      aria-label="BarberHub — página inicial"
    >
      <img
        src={barberhubIcon}
        alt=""
        className="h-8 w-8 object-contain select-none sm:hidden"
        draggable={false}
      />
      <img
        src={barberhubLogo}
        alt=""
        width={642}
        height={128}
        className="hidden h-8 w-auto select-none sm:block"
        draggable={false}
      />
    </Link>
  )
}
