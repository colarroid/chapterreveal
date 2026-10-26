/** Green light drifting in the dark, behind the home page's hero and close, and the pricing header. */
export function Haze() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="hero-haze absolute -inset-[15%]">
        <div className="absolute top-[8%] left-[55%] h-[70%] w-[60%] rounded-full bg-[#1ed760]/20 blur-[120px]" />
        <div className="absolute top-[45%] left-[-5%] h-[60%] w-[55%] rounded-full bg-[#0e8a3e]/25 blur-[140px]" />
        <div className="absolute top-[-10%] left-[15%] h-[45%] w-[40%] rounded-full bg-[#5fe39a]/10 blur-[110px]" />
      </div>
      {/* Darker towards the bottom, where the headline sits. */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/55" />
    </div>
  );
}
