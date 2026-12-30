
export default function DepMapLogo({ size = 'sm' }) {
  const hero = size === 'lg';
  const px = hero ? 64 : 24;
  return (
    <div className={hero ? 'brand brand-lg' : 'brand'}>
      <svg width={px} height={px} viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth={hero ? 2.5 : 4} strokeLinejoin="round" aria-hidden="true">
        <path className="branch" d="M26 32h10M36 32L49 13M36 32h14M36 32l13 19" stroke="var(--accent)" />
        {hero && ['M26 32h10L49 13', 'M26 32h24', 'M26 32h10l13 19'].map((d) => (
          <path key={d} className="signal" d={d} pathLength="100" />
        ))}
        <path d="M15 19l12 7v13l-12 7-12-7V26z" />
        <path d="M3 26l12 7 12-7-12-7z" fill="currentColor" />
        <path d="M15 33v13" />
        {['M49 7l6 6-6 6-6-6z', 'M55 26l6 6-6 6-6-6z', 'M49 45l6 6-6 6-6-6z'].map((d) => (
          <path key={d} className="sat" d={d} fill="var(--panel)" />
        ))}
        {hero && <circle className="ring" cx="15" cy="26" r="4" stroke="var(--accent)" />}
      </svg>
      <span>DepMap</span>
    </div>
  );
}


