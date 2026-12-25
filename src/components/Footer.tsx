import { Link } from 'react-router-dom';

export default function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t-2 border-[#0a0a0a] bg-white mt-auto">
      <div className="site-shell flex flex-col md:flex-row items-stretch">
        {/* Left */}
        <div className="flex-1 px-6 py-6 border-b-2 md:border-b-0 md:border-r-2 border-[#0a0a0a]">
          <p className="font-mono text-xs text-[#666] uppercase tracking-widest">
            © {year} Artagers Grigoryan
          </p>
          <p className="font-mono text-xs text-[#666] mt-1">
            Product Designer · Yerevan, Armenia
          </p>
        </div>

        {/* Center */}
        <div className="flex items-center px-6 py-6 border-b-2 md:border-b-0 md:border-r-2 border-[#0a0a0a]">
          <span className="font-mono text-xs text-[#666] uppercase tracking-widest">
            Designed and built by me
          </span>
        </div>

        {/* Right */}
        {/* Links are min-h-11 (44px) tap targets; the row's padding drops to
            py-3 so the footer stays the height it was. */}
        <div className="flex items-center px-6 py-3">
          <Link
            to="/blog"
            className="inline-flex items-center min-h-11 font-mono text-xs text-[#666] hover:text-[#0a0a0a] uppercase tracking-widest transition-colors mr-6"
          >
            Writing
          </Link>
          <Link
            to="/hire"
            className="inline-flex items-center min-h-11 font-mono text-xs text-[#666] hover:text-[#0a0a0a] uppercase tracking-widest transition-colors"
          >
            For hiring teams
          </Link>
        </div>
      </div>
    </footer>
  );
}
