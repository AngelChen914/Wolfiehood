/**
 * RegisterPage.tsx, at /register
 */
import AuthCard from '@/components/forms/AuthCard';
import RegisterContainer from '@/containers/RegisterContainer';

export default function RegisterPage() {
    return (
        <AuthCard label="Create an account">
            <title>Create an Account · Wolfiehood</title>
            <RegisterContainer />
        </AuthCard>
    );
}
