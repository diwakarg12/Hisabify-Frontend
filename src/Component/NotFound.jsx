import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { FaCompass } from 'react-icons/fa';
import Logo from './Common/Primitives/Logo';
import Button from './Common/Primitives/Button';

// 404 page (#11, Tailwind).
const NotFound = () => {
  const navigate = useNavigate();
  const isAuthenticated = useSelector((s) => s.auth.isAuthenticated);

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-4 bg-[var(--bg-page)]">
      <div className="tactile-card w-full max-w-md p-6 sm:p-8 text-center space-y-5">
        <div className="flex justify-center">
          <Logo size="md" />
        </div>
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--brand-light)] text-[var(--brand)] flex items-center justify-center">
          <FaCompass className="w-7 h-7" />
        </div>
        <div>
          <p className="text-4xl font-extrabold text-[var(--text-primary)] tabular-nums">404</p>
          <h1 className="text-lg font-bold text-[var(--text-primary)] mt-1">Page not found</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-2">
            The page you&apos;re looking for doesn&apos;t exist or was moved.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          <Button onClick={() => navigate(isAuthenticated ? '/dashboard' : '/', { replace: true })}>
            {isAuthenticated ? 'Go to dashboard' : 'Go home'}
          </Button>
          {window.history.length > 1 && (
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Go back
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default NotFound;
