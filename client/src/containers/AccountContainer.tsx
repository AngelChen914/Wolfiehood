/**
 * AccountContainer.tsx
 *
 * The account page: change the avatar, change the password. A new avatar is
 * uploaded the moment it is chosen, and the header's copy of the user is
 * updated with the server's answer, so the new picture appears there too.
 */
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { validatePassword, validateUserName, MIN_PASSWORD_LENGTH } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { useSession, useUser } from '@/context/SessionContext';
import AvatarPicker from '@/components/forms/AvatarPicker';
import Form from '@/components/forms/Form';

type FieldName = 'userName' | 'currentPassword' | 'newPassword' | 'confirm';

export default function AccountContainer() {
    const user = useUser();
    const { setUser } = useSession();
    const navigate = useNavigate();
    const location = useLocation();

    const [userName, setUserName] = useState(user.userName);
    const [sharePortfolio, setSharePortfolio] = useState(user.sharePortfolio);
    const [avatar, setAvatar] = useState<File | null>(null);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [touched, setTouched] = useState<Record<FieldName, boolean>>({
        userName: false, currentPassword: false, newPassword: false, confirm: false
    });
    const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
    const changingPassword = newPassword !== '' || confirmPassword !== '';
    const problems: Record<FieldName, string | null> = {
        userName: validateUserName(userName),
        currentPassword: changingPassword && currentPassword === '' ? 'Enter your current password to change it.' : null,
        newPassword: changingPassword ? validatePassword(newPassword) : null,
        confirm: changingPassword && newPassword !== confirmPassword ? 'The passwords do not match.' : null
    };
    const isProper = Object.values(problems).every((problem) => problem === null);

    const touch = (field: FieldName) => setTouched((current) => ({ ...current, [field]: true }));
    const shown = (field: FieldName) => (touched[field] ? problems[field] : null);
    const clearServerError = (field: string) => setServerErrors(({ [field]: _removed, ...rest }) => rest);

    function leave() {
        if (location.key === 'default') navigate('/', { replace: true });
        else navigate(-1);
    }

    async function complete() {
        setServerErrors({});
        try {
            setUser(await api.updateUser({userName: userName.trim(), sharePortfolio, avatar, ...(changingPassword ? { currentPassword, newPassword } : {})}));
        } catch (error) {
            const fields = error instanceof api.ApiError ? error.fields : {};
            if (Object.keys(fields).length > 0) {
                setServerErrors(fields);
                return;
            }
            throw error;
        }
        leave();
    }

    return (
        <section aria-label="Edit Account" className="card-scroll min-h-0 flex-1 overflow-y-auto px-6 py-6">
            <div className="mx-auto max-w-[30rem] rounded-card bg-sbu-white p-6 shadow-card">
                <h2 className="m-0 mb-4 text-[1.125rem] font-bold">Edit Account</h2>
                <Form id="account-form" onSubmit={complete}>
                    <Form.Error />
                    <AvatarPicker user={user} label="Change Avatar" onChoose={setAvatar} />
                    <Form.Field id="account-email" label="Email (cannot be changed)" type="email" value={user.email} disabled readOnly />
                    <Form.Field id="account-username" label="User name" type="text" autoComplete="nickname"
                                value={userName}
                                error={shown('userName')}
                                onBlur={() => touch('userName')}
                                onChange={(event) => { setUserName(event.target.value); touch('userName'); }} />
                    <label className="flex items-center gap-2 text-[0.9375rem]">
                        <input id="account-share" type="checkbox" checked={sharePortfolio} onChange={(event) => setSharePortfolio(event.target.checked)} />
                        Share my portfolio on my profile and the leaderboard
                    </label>
                    <Form.Field id="account-current-password" label="Current password" type="password"
                                autoComplete="current-password" value={currentPassword}
                                error={shown('currentPassword') ?? serverErrors.currentPassword}
                                onBlur={() => touch('currentPassword')}
                                onChange={(event) => {
                                    setCurrentPassword(event.target.value);
                                    touch('currentPassword');
                                    clearServerError('currentPassword');
                                }} />
                    <Form.Field id="account-new-password" label="New password" type="password"
                                autoComplete="new-password" hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
                                value={newPassword}
                                error={shown('newPassword')}
                                onBlur={() => touch('newPassword')}
                                onChange={(event) => { setNewPassword(event.target.value); touch('newPassword'); }} />
                    <Form.Field id="account-confirm-password" label="Confirm new password" type="password"
                                autoComplete="new-password" value={confirmPassword}
                                error={shown('confirm')}
                                onBlur={() => touch('confirm')}
                                onChange={(event) => { setConfirmPassword(event.target.value); touch('confirm'); }} />
                    <div className="flex justify-end gap-3">
                        <button type="button" onClick={leave}
                                className="mt-1 cursor-pointer rounded-control border border-grey-300 bg-sbu-white px-4 py-2.5 text-base font-semibold text-grey-900 hover:bg-grey-200">
                            Cancel
                        </button>
                        <Form.Submit pendingLabel="Saving…" disabled={!isProper}>Complete</Form.Submit>
                    </div>
                </Form>
            </div>
        </section>
    );
}
