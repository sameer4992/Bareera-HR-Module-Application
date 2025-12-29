// src/pages/NotAuthorized.jsx
import React from 'react';
import { Link } from 'react-router-dom';

export default function NotAuthorized() {
  return (
    <div style={{ padding: 32, textAlign: 'center' }}>
      <h1 style={{ marginBottom: 8 }}>Access denied</h1>
      <p style={{ marginBottom: 16 }}>You don't have permission to view this page.</p>
      <Link to="/" style={{
        display: 'inline-block',
        padding: '8px 12px',
        background: '#2b6cb0',
        color: '#fff',
        borderRadius: 6,
        textDecoration: 'none'
      }}>
        Go back
      </Link>
    </div>
  );
}
