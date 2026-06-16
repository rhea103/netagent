import React from 'react';

export default function ErrorBoundaryBanner({ visible }) {
  if (!visible) return null;
  return (
    <div id="error-boundary-banner" className="error-banner w-full">
      <span className="error-banner-text">Warning: Connection lost or server error (500). Please try again later.</span>
    </div>
  );
}
