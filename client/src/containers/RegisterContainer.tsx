/**
 * RegisterContainer.tsx
 *
 * The sign up form: email, password twice, and an avatar if the user wants
 * one now. Creating the account also logs them in, and the avatar, if chosen,
 * is uploaded straight afterwards, since only a logged in user can have one.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { MIN_PASSWORD_LENGTH, validateEmail, validatePassword, validateUserName } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import Form from '@/components/forms/Form';
import AvatarPicker from '@/components/forms/AvatarPicker';

type FieldName = 'email' | 'username' | 'password' | 'confirm';

export default function RegisterContainer() {
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [avatar, setAvatar] = useState<File | null>(null);
    const [touched, setTouched] = useState<Record<FieldName, boolean>>({
        email: false, username: false, password: false, confirm: false
    });
    const [serverErrors, setServerErrors] = useState<Record<string, string>>({});

    const problems = {
        email: validateEmail(email),
        username: validateUserName(username),
        password: validatePassword(password),
        confirm: password === confirmPassword ? null : 'The passwords do not match.'
    };
    const isProper = Object.values(problems).every((problem) => problem === null);

    const touch = (field: FieldName) => setTouched((current) => ({ ...current, [field]: true }));
    const shown = (field: FieldName) => (touched[field] ? problems[field] : null);
    const clearServerError = (field: string) => setServerErrors(({ [field]: _removed, ...rest }) => rest);

    async function createAccount() {
        setServerErrors({});
        try {
            await api.register({ email, userName: username.trim(), password, avatar });
        } catch (error) {
            const fields = error instanceof api.ApiError ? error.fields : {};
            if (Object.keys(fields).length > 0) {
                setServerErrors(fields);
                return;
            }
            throw error;
        }
        navigate('/login', { replace: true });
    }

    return (
        <>
            <h1 className="m-0 text-center text-[1.5rem] font-bold">Create Account</h1>
            <Form id="register-form" onSubmit={createAccount}>
                <Form.Error />
                <AvatarPicker user={{ email, avatarUrl: null }} label="Choose an Avatar" onChoose={setAvatar} />
                <Form.Field id="register-email" label="Email" type="email" autoComplete="email" autoFocus
                            value={email}
                            error={shown('email') ?? serverErrors.email}
                            onBlur={() => touch('email')}
                            onChange={(event) => { setEmail(event.target.value); touch('email'); clearServerError('email'); }} />
                <Form.Field id="register-username" label="User name" type="text" autoComplete="username"
                            value={username}
                            error={shown('username')}
                            onBlur={() => touch('username')}
                            onChange={(event) => { setUsername(event.target.value); touch('username'); }} />
                <Form.Field id="register-password" label="Password" type="password" autoComplete="new-password"
                            hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
                            value={password}
                            error={shown('password')}
                            onBlur={() => touch('password')}
                            onChange={(event) => { setPassword(event.target.value); touch('password'); }} />
                <Form.Field id="register-confirm-password" label="Confirm Password" type="password"
                            autoComplete="new-password"
                            value={confirmPassword}
                            error={shown('confirm')}
                            onBlur={() => touch('confirm')}
                            onChange={(event) => { setConfirmPassword(event.target.value); touch('confirm'); }} />
                <Form.Submit pendingLabel="Creating Your Account…" disabled={!isProper}>Create Account</Form.Submit>
            </Form>
            <p className="m-0 text-center text-[0.9375rem] text-grey-700">
                Already have an account? <Link to="/login" className="font-semibold text-sbu-red">Log in</Link>
            </p>
        </>
    );
}
