/**
 * AppLayout.tsx
 *
 * The GUARD for every page behind the login, and the frame they share.
 *
 * Nobody logged in, and the pages inside are never rendered at all: <Navigate>
 * sends the browser to the splash screen instead. A page inside this layout
 * can therefore take a logged in user for granted (see useUser).
 *
 * The guard is for the user's sake, not for security. Anybody can change the
 * JavaScript running in their own browser, so what actually keeps lists
 * private is the server: authenticate.ts, and owner_id on every query.
 */
import { Navigate, Outlet, useLocation } from 'react-router';
import { useSession } from '@/context/SessionContext';
import AppHeader from '@/components/navigation/AppHeader';

export default function AppLayout() {
    const { user, loggedOut } = useSession();
    const locate = useLocation();

    // the server has not answered yet
    if (user === undefined) {
        return <p className="m-auto pt-[40vh] text-center text-[1.0625rem] text-grey-500">Loading…</p>;
    }
    if (user === null) {
        return loggedOut ? <Navigate to="/" replace /> : <Navigate to="/login" replace state={{ from: locate }} />; 
    }

    return (
        <div id="app" className="flex h-screen flex-col">
            <AppHeader />
            <main className="overflow-y-auto p-5">
                <div className="mx-auto max-w-[85rem]">
                    <Outlet />
                </div>
            </main>
        </div>
    );
}
