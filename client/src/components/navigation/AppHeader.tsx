/**
 * AppHeader.tsx
 *
 * The red bar across the top of every page behind the login. AppLayout
 * renders it once, above its <Outlet />, so it stays put, avatar menu and
 * all, while the pages beneath it change.
 */
import { Link, NavLink } from 'react-router';
import AvatarMenu from './AvatarMenu';
import { useSession } from '@/context/SessionContext';

const SCREENS = [
    {to: '/markets', label:'Markets'},
    {to: '/trending', label:'Trending'},
    {to: '/lists', label:'Lists'},
    {to: '/investors', label:'Investors'},
]

export default function AppHeader() {
    const { user } = useSession();
    const links = user ? [...SCREENS, {to:'/portfolio', label: 'Portfolio'}] : SCREENS;
    return (
        <header className="relative z-10 flex items-center justify-center gap-4 bg-sbu-red px-6 py-3
                           text-sbu-white shadow-bar max-[46rem]:justify-start max-[46rem]:px-4">
            <Link to={user ? '/markets' : '/'} aria-label="Wolfie hood, welcome page"
                  className="flex items-center gap-3 text-sbu-white no-underline">
                {/* alt is empty because the words beside it already say Wolfie Lists */}
                <img className="h-11 w-auto drop-shadow-[0_0.125rem_0.25rem_rgba(0,0,0,0.35)]
                                max-[46rem]:h-9"
                     src="/images/wolfie-logo.png" alt="" width="1464" height="1054" />
                <span className="font-script text-[2.5rem] leading-[1.1]
                                 tracking-[0.03em] [text-shadow:0_0.125rem_0.25rem_rgba(0,0,0,0.35)]
                                 max-[46rem]:text-[1.875rem]">
                    Wolfiehood
                </span>
            </Link>

            <nav className="flex flex-wrap items-center gap-1">
                {links.map(({ to, label}) => (
                    <NavLink key={to} to = {to} className={({isActive}) => 
                            `rounded-control px-3 py-1.5 text-[0.9rem] font-semibold text-sbu-white no-underline ${isActive ? 'bg-black/30' : 'hover:bg-black/15'}`
                        }
                    >
                        {label}
                    </NavLink>
                ))}
            </nav>

            <div className="absolute top-1/2 right-6 -translate-y-1/2 max-[46rem]:right-4">
                <AvatarMenu />
            </div>
        </header>
    );
}
