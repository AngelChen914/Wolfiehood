import { Outlet } from 'react-router';
import AppHeader from '@/components/navigation/AppHeader';

export default function GuestLayout() {
    return (
        <div className="flex h-screen flex-col">
            <AppHeader />
            <main className="overflow-y-auto p-5">
                <div className="mx-auto max-w-[85rem]">
                    <Outlet />
                </div>
            </main>
        </div>
    );
}