export type AppDestination =
  | 'orthopad'
  | 'zmk'
  | 'keymap'
  | 'encoder'
  | 'lighting'
  | 'macros'
  | 'tapdance'
  | 'combos'
  | 'overrides'
  | 'altrepeat'
  | 'qmksettings'
  | 'tester'
  | 'profiles'
  | 'layout'
  | 'actions'
  | 'console'
  | 'manual';

export type DestinationItem = { id: AppDestination; label: string; icon: string; title: string; description: string };

const META: Record<AppDestination, Pick<DestinationItem, 'label' | 'icon' | 'title' | 'description'>> = {
  orthopad: { label: 'OrthoPad', icon: 'settings', title: 'OrthoPad CAD Configurator', description: 'Configure OrthoPad over USB' },
  zmk: { label: 'ZMK Studio', icon: 'bluetooth', title: 'ZMK Studio Wireless & USB', description: 'Configure ZMK Studio keyboards over BLE or USB Serial' },
  keymap: { label: 'Keymap', icon: 'keyboard', title: 'Keymap Editor', description: 'Assign keycodes to each key on the matrix' },
  encoder: { label: 'Encoder', icon: 'settings', title: 'Encoder Configuration', description: 'Configure rotary encoder actions' },
  lighting: { label: 'Lighting', icon: 'sun', title: 'Lighting & Custom Menus', description: 'Adjust RGB, VialRGB, and V3 custom menus' },
  macros: { label: 'Macros', icon: 'terminal', title: 'Macro Editor', description: 'Build and record VIA/Vial macro sequences' },
  tapdance: { label: 'Tap Dance', icon: 'layers', title: 'Vial Tap Dance', description: 'Configure tap, hold, double-tap, and tap-hold keys' },
  combos: { label: 'Combos', icon: 'keyboard', title: 'Vial Combos', description: 'Trigger output keys by pressing multiple keys together' },
  overrides: { label: 'Key Overrides', icon: 'settings', title: 'Vial Key Overrides', description: 'Override modifier + key combinations dynamically' },
  altrepeat: { label: 'Alt Repeat', icon: 'layers', title: 'Vial Alt Repeat Keys', description: 'Customize alternate repeat key pairs' },
  qmksettings: { label: 'QMK Settings', icon: 'settings', title: 'Vial QMK Settings', description: 'Tune tapping term, permissive hold, auto-shift, and mouse keys live' },
  tester: { label: 'Key Tester', icon: 'keyboard', title: 'Key & Matrix Tester', description: 'Test OS key events and hardware switch matrix live' },
  profiles: { label: 'Profiles', icon: 'profile', title: 'Profile Manager', description: 'Export and import AirVIA, VIA, and Vial (.vil) backups' },
  layout: { label: 'Layout', icon: 'layers', title: 'Layout Options', description: 'Configure dynamic layout options (ANSI/ISO, split keys)' },
  actions: { label: 'Actions', icon: 'trash', title: 'Device Actions', description: 'Reset, bootloader, unlock/lock, and device tools' },
  console: { label: 'Console', icon: 'terminal', title: 'Debug Console', description: 'Packet log and debug output' },
  manual: { label: 'Manual Pengguna', icon: 'help', title: 'Manual Pengguna', description: 'User manual and documentation' },
};

export const navigationGroups = [
  {
    label: 'Configure',
    items: ['keymap', 'encoder', 'lighting', 'macros'],
    children: [
      { label: 'Special Macropad', items: ['orthopad'] },
      { label: 'ZMK Ecosystem', items: ['zmk'] },
      { label: 'Vial Dynamic', items: ['tapdance', 'combos', 'overrides', 'altrepeat', 'qmksettings'] },
    ],
  },
  { label: 'Workspace', items: ['tester', 'profiles', 'layout'], children: [] },
  { label: 'Advanced', items: ['actions', 'console'], children: [] },
  { label: 'Help', items: ['manual'], children: [] },
] as const;

export function destinationById(id: AppDestination): DestinationItem | undefined {
  const meta = META[id];
  return meta ? { id, ...meta } : undefined;
}

const resolve = (ids: AppDestination[]): DestinationItem[] =>
  ids.map(id => destinationById(id)!).filter(Boolean);

export const primaryMobileDestinations: DestinationItem[] = resolve(['orthopad', 'keymap', 'encoder', 'manual']);

export const advancedMobileDestinations: DestinationItem[] = resolve([
  'zmk',
  'lighting',
  'macros',
  'tapdance',
  'combos',
  'overrides',
  'altrepeat',
  'qmksettings',
  'tester',
  'profiles',
  'layout',
  'actions',
  'console',
]);
