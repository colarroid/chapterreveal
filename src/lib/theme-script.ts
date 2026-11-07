// Read by both the root layout (server) and the toggle (client).
export const THEME_KEY = "scripture.theme";

/**
 * The theme everyone gets, with the toggle hidden. Light for now; set it to
 * null to bring back the toggle and the saved or system theme.
 */
export const LOCKED_THEME: "light" | "dark" | null = null;

/**
 * The signed-in app (the consoles, history, settings and first-time setup) is
 * always light; the theme choice is the website's. Matched against the path,
 * and the church admin platform is light at every path of its own address.
 */
export const LIGHT_ONLY = "^/(scriptures|dashboard|songs|slides|history|sermons|members|companion|c|settings|onboarding)(/|$)";

/** Runs before first paint so a saved theme never flashes the other one. */
export const themeScript = LOCKED_THEME
  ? `document.documentElement.dataset.theme=${JSON.stringify(LOCKED_THEME)}`
  : `try{var d=document.documentElement.dataset;if(location.hostname.indexOf("church.")===0||new RegExp(${JSON.stringify(LIGHT_ONLY)}).test(location.pathname)){d.theme="light"}else{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")d.theme=t}}catch(e){}`;
