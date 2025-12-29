import React from 'react';
import { Navigate } from 'react-router-dom';
import { useCurrentUser } from '../hooks/useCurrentUser';
import Loading from './Loading';

export default function ProtectedRoute({ children, allowedRoles = null }) {
  const { user, profile, loading } = useCurrentUser();

  // Wait until finished loading
                                
  if (loading) return <Loading />;

  // If still no user, redirect to login
  if (!user) return <Navigate to="/login" replace />;

  // Role-based check (case-insensitive)
  if (
    allowedRoles &&
    profile &&
    !allowedRoles.map(r => r.toLowerCase()).includes(
      (profile.role || '').toLowerCase()
    )
  ) {
    return <Navigate to="/not-authorized" replace />;
  }

  return children;
}
