'use client';

import { useEffect } from 'react';

export default function AdminError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error('Admin Module Exception:', error);
    }, [error]);

    return (
        <div style={{ padding: '60px', textAlign: 'center', fontFamily: 'var(--font-serif)' }}>
            <h2 style={{ color: '#d9534f', marginBottom: '16px', fontSize: '2rem' }}>Request Could Not Be Processed</h2>
            <p style={{ marginBottom: '24px', color: '#666', fontFamily: 'Figtree, sans-serif' }}>
                {error.message.includes('D1') || error.message.includes('binding')
                    ? "Database Setup Needed: Cloudflare D1 database binding (DB) is not active yet. Once the D1 database ID is bound in Worker settings, edits and saves will persist immediately."
                    : error.message.includes('maximum allowed size') || error.message.includes('Payload') || error.message.includes('4.5 MB')
                        ? "File Upload Error: The file you attempted to save was too large. Please compress it under 4.5MB and try again."
                        : error.message.includes('mime type') || error.message.includes('format is not supported') || error.message.includes('supported')
                            ? "File Upload Error: The image format (like AVIF or HEIC) is not supported. Please upload a standard JPEG, PNG, or WebP."
                            : `Action Failed: ${error.message || "An unexpected error occurred during your request."}`}
            </p>
            <button
                onClick={() => reset()}
                style={{ padding: '12px 24px', background: '#111', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontFamily: 'Figtree, sans-serif' }}
            >
                Dismiss & Try Again
            </button>
        </div>
    );
}
