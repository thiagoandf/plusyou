// Runs before the page is first drawn, so it never flashes in the wrong colours.
// It is a file of its own because the security policy forbids inline scripts.
// src/lib/theme.ts changes the theme later on; keep the key and colours in step.
{
  let chosen = null;
  try {
    chosen = localStorage.getItem("theme");
  } catch {
    // Storage is blocked: follow the device.
  }
  const light = chosen ? chosen === "light" : matchMedia("(prefers-color-scheme: light)").matches;
  if (light) {
    document.documentElement.dataset.theme = "light";
    document.querySelector('meta[name="color-scheme"]').content = "light";
    document.querySelector('meta[name="theme-color"]').content = "#fafafa";
  }
}
