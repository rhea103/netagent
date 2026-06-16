import React from 'react';

export default function Header() {
  return (
    <header className="glass-nav">
      <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
        <h1 className="nav-logo">NetAgent Security Ops Center</h1>
        <span className="env-badge" id="env-badge">PRODUCTION</span>
      </div>
    </header>
  );
}
