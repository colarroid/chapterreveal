import { BrandLogo } from "@/components/brand-logo";

// The home page's opening, timed after bigheads.co's: a dark screen, the white
// mark fades in, the words scramble from symbols into a line either side of it
// (above and below on phones), a short hold, then the whole screen fades away
// into the hero.
//
// On every full load or reload of the home page, but not when moving back to
// it within the site, and never for anyone who prefers reduced motion or
// arrives at a #section. It's hidden until the script below turns it on, so
// without scripts nothing shows, and the animation itself (globals.css, .intro)
// ends hidden with no help from scripts.
//
// data-intro="hold" keeps the hero, header logo and offer bar waiting; at
// "lift" they start, behind the fading screen; then the attribute goes, so
// moving back to this page within the site doesn't open it again.

const LIFT_MS = 1900;
const END_MS = 2650;

// Each word starts 60 ms after the last: symbols for 200 ms, growing to the
// word's length, then the real letters come in from the left over 600 ms.
const script = `(function(){try{var d=document.documentElement;if(location.hash||matchMedia("(prefers-reduced-motion: reduce)").matches)return;d.dataset.intro="hold";setTimeout(function(){d.dataset.intro="lift"},${LIFT_MS});setTimeout(function(){delete d.dataset.intro},${END_MS});var c="$%^&#@*",b="\u00a0",w=[].slice.call(document.querySelectorAll(".intro-line span")),f=w.map(function(e){var t=e.textContent;e.textContent=b;return t}),s=performance.now(),i=setInterval(function(){var a=performance.now()-s,m=!0;w.forEach(function(e,n){var x=a-300-n*60,v=f[n],l=v.length;if(x<800)m=!1;if(x<0)return;var r=Math.floor(l*Math.min(1,Math.max(0,(x-200)/600))),u=Math.ceil(l*Math.min(1,x/200)),t=v.slice(0,r);while(t.length<u)t+=c[Math.floor(Math.random()*c.length)];e.textContent=t||b});if(m)clearInterval(i)},50)}catch(e){}})();`;

export function Intro() {
  return (
    <>
      <div aria-hidden className="intro">
        <p className="intro-line intro-line-left">
          <span suppressHydrationWarning>AI-powered</span>
          <br />
          <span suppressHydrationWarning>projection</span>
        </p>
        <span className="intro-mark">
          <BrandLogo mark className="h-full" />
        </span>
        <p className="intro-line intro-line-right">
          <span suppressHydrationWarning>For church</span>
          <br />
          <span suppressHydrationWarning>media teams</span>
        </p>
      </div>
      {/* After the words it scrambles, before the page it covers. */}
      <script dangerouslySetInnerHTML={{ __html: script }} />
    </>
  );
}
