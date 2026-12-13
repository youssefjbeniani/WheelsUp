type Rgb = [number, number, number];

const white: Rgb = [255, 255, 255];
const black: Rgb = [0, 0, 0];

export function normalizeBrandColor(value: string): string | undefined {
  const hex = value.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(hex)) return '#' + hex;
  if (/^[0-9a-f]{3}$/.test(hex)) return '#' + [...hex].map(digit => digit.repeat(2)).join('');
}

function toRgb(hex: string): Rgb {
  return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16)) as Rgb;
}

function luminance(color: Rgb) {
  const [red, green, blue] = color.map(channel => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(color: Rgb, surface: Rgb) {
  const first = luminance(color) + 0.05;
  const second = luminance(surface) + 0.05;
  return Math.max(first, second) / Math.min(first, second);
}

function mix(color: Rgb, toward: Rgb, amount: number): Rgb {
  return color.map((channel, index) => Math.round(channel + (toward[index] - channel) * amount)) as Rgb;
}

function accessibleAccent(color: Rgb, surface: Rgb, toward: Rgb) {
  // Leave room for the button's 90% opacity hover state.
  for (let percent = 0; percent < 100; percent += 2) {
    const shade = mix(color, toward, percent / 100);
    if (contrast(shade, surface) >= 5.5) return shade;
  }
  return toward;
}

function hslChannels(color: Rgb) {
  const [red, green, blue] = color.map(value => value / 255);
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const difference = maximum - minimum;
  const lightness = (maximum + minimum) / 2;
  let hue = 0;
  let saturation = 0;

  if (difference) {
    saturation = difference / (1 - Math.abs(2 * lightness - 1));
    if (maximum === red) hue = ((green - blue) / difference + 6) % 6;
    else if (maximum === green) hue = (blue - red) / difference + 2;
    else hue = (red - green) / difference + 4;
  }
  return `${hue * 60} ${saturation * 100}% ${lightness * 100}%`;
}

function foreground(background: Rgb) {
  return contrast(background, black) > contrast(background, white) ? '0 0% 0%' : '0 0% 100%';
}

export function colorTokens(hex: string) {
  const color = toRgb(hex);
  return { background: hslChannels(color), foreground: foreground(color) };
}

export function brandingPalette(primaryHex: string, secondaryHex: string, dark: boolean) {
  const primary = toRgb(primaryHex);
  const secondary = toRgb(secondaryHex);
  // Use the closest-contrast neutral surface from the admin stylesheet in each mode.
  const surface = dark ? toRgb('#29352f') : toRgb('#eaeff0');
  const toward = dark ? white : black;
  const action = accessibleAccent(primary, surface, toward);
  const alternate = accessibleAccent(secondary, surface, toward);
  const accent = mix(dark ? toRgb('#1c2822') : white, secondary, dark ? 0.24 : 0.14);
  const sidebarAccent = mix(toRgb('#14241e'), accessibleAccent(primary, toRgb('#14241e'), white), 0.23);

  return {
    '--brand-primary': hslChannels(action),
    '--brand-primary-foreground': foreground(action),
    '--brand-secondary': hslChannels(alternate),
    '--brand-secondary-foreground': foreground(alternate),
    '--brand-accent': hslChannels(accent),
    '--brand-accent-foreground': foreground(accent),
    '--brand-sidebar-accent': hslChannels(sidebarAccent),
    '--brand-sidebar-accent-foreground': foreground(sidebarAccent),
    '--brand-sidebar-ring': hslChannels(accessibleAccent(secondary, sidebarAccent, white)),
  };
}
