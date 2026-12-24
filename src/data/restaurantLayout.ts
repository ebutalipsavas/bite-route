/**
 * Where everything in the restaurants stands. All numbers are fractions of the 2:3 restaurant art: x = middle, y = feet
 * (or the hanging point, see `origin`), h = height or w = width. src/tests/restaurantLayout.test.ts keeps the plan free of overlaps
 * (it compares the real outlines of the pictures, not their boxes).
 *
 * Every piece has a real-world size, and the closer it stands to the viewer the bigger it gets, like the paving stones under it:
 *   by the wall        left of the door, against the facade
 *   on the plaza       carts and seats on the left, low pieces on the right under the customers
 *   customers' lane    from the right edge to the door: always free
 */
export interface Spot { x: number; y: number; h?: number; w?: number; origin?: number; angle?: number; /** fixed to the building: no shadow on the ground */ hang?: true }

/** the part of the art that every phone shows (the tallest one, 20.5:9, cuts the sides the most) */
export const VIEW = { x0: 0.114, x1: 0.886, bottom: 0.955 };

/** walk-in customers: they come from the right along the free lane and wait at the door */
export const CUSTOMERS = { h: 0.172, spots: [{ x: 0.625, y: 0.78 }, { x: 0.8, y: 0.78 }] };
/** the country arrows at the edges: under the name plate and over the furniture, inside between the painting and the jukebox */
export const ARROWS_Y = { outside: 0.315, inside: 0.382 };

/** Italy, outside. One spot per option where the options differ in shape. */
export const OUTSIDE: Record<string, Spot | Spot[]> = {
  // on the building
  sign: { x: 0.5, y: 0.3, w: 0.36, origin: 0.5, angle: -6 }, // screwed onto the awning, painted along its slope
  lights: [{ x: 0.54, y: 0.36, w: 0.7, origin: 0.5, angle: -5 }, { x: 0.415, y: 0.475, h: 0.09, hang: true }, { x: 0.353, y: 0.665, h: 0.25 }], // string on the awning / two wall lanterns (see LANTERNS) / street lamp between oven and table
  grand: [{ x: 0.435, y: 0.415, w: 0.46, origin: 0.5, angle: -5 }, { x: 0.235, y: 0.385, h: 0.14, hang: true }, { x: 0.435, y: 0.405, w: 0.46, origin: 0.5, angle: -5 }], // garland over the window / balloons tied to the awning / bow garland
  // by the wall: the oven at the corner, the table under the window
  oven: [{ x: 0.218, y: 0.678, h: 0.178 }, { x: 0.218, y: 0.678, h: 0.18 }, { x: 0.218, y: 0.678, h: 0.156 }],
  tables: [{ x: 0.444, y: 0.672, h: 0.09 }, { x: 0.444, y: 0.672, h: 0.092 }, { x: 0.444, y: 0.672, h: 0.09 }],
  // on the plaza: a bench under the flower arch, the menu board on the way to the door, plants, the fountain
  garden: [{ x: 0.262, y: 0.938, h: 0.23 }, { x: 0.262, y: 0.938, h: 0.23 }, { x: 0.262, y: 0.938, h: 0.192 }],
  kitchen: [{ x: 0.262, y: 0.95, h: 0.1 }, { x: 0.262, y: 0.95, h: 0.108 }, { x: 0.262, y: 0.95, h: 0.08 }],
  counter: [{ x: 0.47, y: 0.79, h: 0.1 }, { x: 0.47, y: 0.79, h: 0.098 }, { x: 0.47, y: 0.79, h: 0.104 }],
  plants: [{ x: 0.5, y: 0.948, h: 0.118 }, { x: 0.5, y: 0.948, h: 0.138 }, { x: 0.5, y: 0.948, h: 0.088 }],
  fountain: [{ x: 0.766, y: 0.95, h: 0.135 }, { x: 0.766, y: 0.95, h: 0.158 }, { x: 0.766, y: 0.95, h: 0.158 }],
};
/** the two wall lanterns: at the corner of the house, and between the window and the door */
export const LANTERNS = [0.212, 0.603];

/** Italy, inside: piano and jukebox at the back wall, showcases at the sides, dining tables and bar in front; the aisle to the kitchen door stays free for the host */
export const INSIDE: Record<string, Spot> = {
  chandelier: { x: 0.335, y: 0.25, w: 0.135, origin: 0 }, // a pair on the two middle beams (CHANDELIERS), on a chain from BEAM_Y
  painting: { x: 0.797, y: 0.346, h: 0.11, hang: true },
  piano: { x: 0.238, y: 0.592, h: 0.156 },
  jukebox: { x: 0.79, y: 0.584, h: 0.166 },
  aquarium: { x: 0.192, y: 0.734, h: 0.136 },
  cakes: { x: 0.775, y: 0.727, h: 0.138 },
  dining: { x: 0.288, y: 0.95, h: 0.214 },
  bar: { x: 0.716, y: 0.95, h: 0.222 },
};
export const CHANDELIERS = [0.335, 0.655];
export const BEAM_Y = 0.112;
export const HOST: Spot = { x: 0.488, y: 0.765, h: 0.18 };

/** the other countries, sorted from the wall to the front */
export const COUNTRY: Record<string, Record<string, Spot>> = {
  usa: {
    palm: { x: 0.202, y: 0.657, h: 0.162 }, neon_post: { x: 0.496, y: 0.657, h: 0.143 }, shake_cart: { x: 0.357, y: 0.686, h: 0.145 },
    gumball: { x: 0.8, y: 0.948, h: 0.162 }, menu_board: { x: 0.6, y: 0.948, h: 0.16 }, patio: { x: 0.309, y: 0.948, h: 0.258 },
  },
  japan: {
    display: { x: 0.428, y: 0.667, h: 0.171 }, cherry: { x: 0.216, y: 0.667, h: 0.148 }, bonsai: { x: 0.466, y: 0.781, h: 0.12 },
    bench: { x: 0.268, y: 0.928, h: 0.233 }, stone_lantern: { x: 0.548, y: 0.948, h: 0.177 }, basin: { x: 0.761, y: 0.948, h: 0.161 },
  },
  turkey: {
    lamps: { x: 0.4, y: 0.667, h: 0.187 }, pomegranate: { x: 0.211, y: 0.667, h: 0.144 }, copper_jug: { x: 0.475, y: 0.758, h: 0.11 },
    tea_table: { x: 0.515, y: 0.902, h: 0.099 }, simit_cart: { x: 0.269, y: 0.917, h: 0.235 }, bench: { x: 0.765, y: 0.927, h: 0.142 },
  },
  mexico: {
    cactus: { x: 0.193, y: 0.667, h: 0.161 }, guitar: { x: 0.283, y: 0.677, h: 0.14 }, pinata: { x: 0.42, y: 0.681, h: 0.18 },
    elote_cart: { x: 0.25, y: 0.87, h: 0.191 }, sombrero_table: { x: 0.478, y: 0.948, h: 0.199 }, fountain: { x: 0.779, y: 0.948, h: 0.162 },
  },
  france: {
    bread: { x: 0.199, y: 0.657, h: 0.146 }, bicycle: { x: 0.447, y: 0.657, h: 0.133 }, lamp: { x: 0.323, y: 0.678, h: 0.278 },
    flower_cart: { x: 0.264, y: 0.876, h: 0.206 }, macarons: { x: 0.474, y: 0.944, h: 0.199 }, bistro: { x: 0.726, y: 0.948, h: 0.161 },
  },
  china: {
    lantern_post: { x: 0.202, y: 0.647, h: 0.147 }, bamboo: { x: 0.468, y: 0.647, h: 0.127 }, fan: { x: 0.318, y: 0.676, h: 0.098 },
    steamer_cart: { x: 0.279, y: 0.925, h: 0.245 }, tea_table: { x: 0.57, y: 0.929, h: 0.145 }, lion: { x: 0.795, y: 0.948, h: 0.162 },
  },
  india: {
    garland: { x: 0.404, y: 0.668, h: 0.174 }, mango_tree: { x: 0.203, y: 0.672, h: 0.135 }, spice_cart: { x: 0.24, y: 0.851, h: 0.168 },
    lamp: { x: 0.629, y: 0.929, h: 0.138 }, elephant: { x: 0.782, y: 0.936, h: 0.159 }, chai: { x: 0.457, y: 0.948, h: 0.202 },
  },
  brazil: {
    fruit_stand: { x: 0.22, y: 0.509, h: 0.161 }, palm: { x: 0.411, y: 0.515, h: 0.171 }, surfboard: { x: 0.584, y: 0.516, h: 0.162 },
    juice_cart: { x: 0.314, y: 0.689, h: 0.19 }, samba_drum: { x: 0.74, y: 0.948, h: 0.162 }, parasol: { x: 0.33, y: 0.948, h: 0.265 },
  },
  korea: {
    pine: { x: 0.515, y: 0.562, h: 0.148 }, lantern: { x: 0.362, y: 0.562, h: 0.178 }, drum: { x: 0.2, y: 0.562, h: 0.138 },
    stall: { x: 0.298, y: 0.818, h: 0.266 }, bench: { x: 0.751, y: 0.925, h: 0.123 }, kimchi_jars: { x: 0.49, y: 0.948, h: 0.189 },
  },
};

export const spotOf = (def: Spot | Spot[], option: number) => (Array.isArray(def) ? def[option] : def);
