export function Logo({ onClick }) {
  return (
    <a className="logo" href="/" onClick={(e) => { if (onClick) { e.preventDefault(); onClick(); } }} aria-label="SkyWays, home">
      <img src="/logo.svg" alt="" width="40" height="40" />
      <span>SkyWays</span>
    </a>
  );
}
