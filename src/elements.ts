// Atomic number and mass number. A mass of zero denotes the incoming electron.
export type Ion = readonly [z: number, a: number]
export interface Stage {
  readonly name: string
  readonly symbol: string
  readonly product: Ion
  readonly inputs: readonly Ion[]
  readonly reaction: string
  readonly equation: string
  readonly era: string
  readonly tint: number
  readonly targets: readonly [number, number]
  readonly width: number
  readonly sweep: number
  readonly scale: readonly [number, string, number, string]
  readonly fact: string
}
const alpha = [2, 4] as const
const oxygen = [8, 16] as const
// Angles in degrees, half-periods in milliseconds. Instrument scales are illustrative.
export const stages: readonly Stage[] = [
  {
    name: 'Hydrogen',
    symbol: 'H',
    product: [1, 1],
    inputs: [
      [1, 1],
      [0, 0],
    ],
    reaction: 'A proton captures an electron to form hydrogen',
    equation: 'p⁺ + e⁻ → ¹H + γ',
    era: 'Big Bang recombination',
    tint: 0xffce68,
    targets: [68, 112],
    width: 34,
    sweep: 1620,
    scale: [30, 'eV', 10, 'T'],
    fact: 'A free proton captures an electron and emits a photon.',
  },
  {
    name: 'Helium',
    symbol: 'He',
    product: alpha,
    inputs: [
      [1, 2],
      [1, 3],
    ],
    reaction: 'Two hydrogen nuclei fuse into helium and release a neutron',
    equation: '²H + ³H → ⁴He + n',
    era: 'Tokamak fusion',
    tint: 0xff982e,
    targets: [106, 76],
    width: 31,
    sweep: 1510,
    scale: [240, 'MK', 18, 'T'],
    fact: 'Two isotopes of hydrogen fuse and release a fast neutron.',
  },
  {
    name: 'Carbon',
    symbol: 'C',
    product: [6, 12],
    inputs: [alpha, alpha, alpha],
    reaction: 'Three helium nuclei fuse to form carbon',
    equation: '3 × ⁴He → ¹²C + γ',
    era: 'Triple-alpha · Red giant core',
    tint: 0xff2849,
    targets: [83, 120],
    width: 28,
    sweep: 1420,
    scale: [320, 'MK', 60, 'GPa'],
    fact: 'Two helium nuclei briefly form beryllium-8 before a third arrives.',
  },
  {
    name: 'Oxygen',
    symbol: 'O',
    product: oxygen,
    inputs: [[6, 12], alpha],
    reaction: 'Carbon and helium fuse to form oxygen',
    equation: '¹²C + ⁴He → ¹⁶O + γ',
    era: 'Helium burning · Massive star',
    tint: 0xff6354,
    targets: [102, 54],
    width: 25,
    sweep: 1330,
    scale: [450, 'MK', 90, 'GPa'],
    fact: 'Carbon captures another helium nucleus to form oxygen.',
  },
  {
    name: 'Silicon',
    symbol: 'Si',
    product: [14, 28],
    inputs: [oxygen, oxygen],
    reaction: 'Two oxygen nuclei fuse to form silicon and helium',
    equation: '¹⁶O + ¹⁶O → ²⁸Si + ⁴He',
    era: 'Oxygen-burning shell',
    tint: 0xffb899,
    targets: [125, 98],
    width: 22,
    sweep: 1240,
    scale: [3000, 'MK', 160, 'GPa'],
    fact: 'One branch of oxygen fusion produces silicon and an alpha particle.',
  },
  {
    name: 'Iron',
    symbol: 'Fe',
    product: [26, 56],
    inputs: [[24, 52], alpha],
    reaction: 'Chromium and helium fuse to form iron',
    equation: '⁵²Cr + ⁴He → ⁵⁶Fe + γ',
    era: 'Core-collapse threshold',
    tint: 0xbe94ff,
    targets: [134, 141],
    width: 19,
    sweep: 1150,
    scale: [9, 'MeV', 210, 'GPa'],
    fact: 'Iron-56 is among the most tightly bound nuclei.',
  },
  {
    name: 'Gold',
    symbol: 'Au',
    product: [79, 197],
    inputs: [
      [56, 138],
      [0, 1],
    ],
    reaction: 'A shower of neutrons helps turn barium into gold',
    equation: '¹³⁸Ba + n flux → β⁻ chain → ¹⁹⁷Au',
    era: 'Rapid capture · Neutron star merger',
    tint: 0xffbe24,
    targets: [72, 143],
    width: 16,
    sweep: 1070,
    scale: [12, 'MeV', 300, 'GPa'],
    fact: 'Rapid neutron capture and beta decay build heavy elements such as gold.',
  },
  {
    name: 'Uranium',
    symbol: 'U',
    product: [92, 238],
    inputs: [
      [82, 208],
      [0, 1],
    ],
    reaction: 'Lead absorbs neutrons and gradually turns into uranium',
    equation: '²⁰⁸Pb + n flux → β⁻ chain → ²³⁸U',
    era: 'Actinide synthesis · Rapid capture',
    tint: 0x28bfff,
    targets: [113, 73],
    width: 14,
    sweep: 990,
    scale: [16, 'MeV', 400, 'GPa'],
    fact: 'Heavy nuclei can deform like liquid drops as they approach fission.',
  },
  {
    name: 'Californium',
    symbol: 'Cf',
    product: [98, 249],
    inputs: [
      [96, 248],
      [0, 1],
    ],
    reaction: 'Curium captures a neutron and decays into californium',
    equation: '²⁴⁸Cm + n → β⁻ chain → ²⁴⁹Cf',
    era: 'High-flux reactor · Neutron capture',
    tint: 0x178fff,
    targets: [58, 121],
    width: 11,
    sweep: 920,
    scale: [25, 'MeV', 28, 'T'],
    fact: 'Neutron capture in curium followed by beta decays can produce californium-249.',
  },
  {
    name: 'Oganesson',
    symbol: 'Og',
    product: [118, 294],
    inputs: [
      [98, 249],
      [20, 48],
    ],
    reaction: 'Californium and calcium fuse to form oganesson',
    equation: '²⁴⁹Cf + ⁴⁸Ca → ²⁹⁴Og + 3n',
    era: 'Superheavy fusion · Element 118',
    tint: 0x388aff,
    targets: [90, 108],
    width: 8,
    sweep: 850,
    scale: [500, 'MeV', 36, 'T'],
    fact: 'The finale slows the sub-millisecond alpha decay of oganesson-294 so you can see it.',
  },
]
