const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
canvas.focus();

const T = 40; // tile size in pixels
const CONE_RANGE = 220;              // vision distance in pixels (~5.5 tiles)
const CONE_HALF_ANGLE = Math.PI / 4; // 45° either side = 90° total cone
const TILE_FIRE = 5;
const TILE_WATER = 8;
const TILE_WATER_COIN = 9; // water tile that also contains a coin
const WATER_SPEED_MULT = 0.55;
const PLAYER_AIR_DRAIN = 1 / (60 * 2.888);
const PLAYER_AIR_RESTORE = 1 / (60 * 3);
const ENEMY_AIR_DRAIN = 1 / (60 * 6);
const ENEMY_AIR_RESTORE = 1 / (60 * 2.5);
const ENEMY_DEATH_ANIM_FRAMES = 50;
const TILE_ICE = 11;
const TILE_ICE_COIN = 12;  // ice tile that also contains a coin
const ICE_SLIDE_SPEED = 5; // px per frame while sliding — faster than walking (3)
const ICE_ALIGN_SPEED = 6; // px per frame to ease into the centre of the ice lane

// Waypoint helper — converts tile (row, col) to pixel position matching player offset
function wp(r, c) { return { x: c * T + 6, y: r * T + 6 }; }
const TILE_TORCH = 13;                 // torch (flashlight) pickup — dark levels
const PORTAL_MIN = 20, PORTAL_MAX = 25; // portal tiles: each value appears exactly twice and links the pair
const VIEW_MAX_W = 800, VIEW_MAX_H = 600; // scrolling levels show this much of the board at once
const CAM_MARGIN_X = 6 * T;            // camera starts scrolling when you get this close to a side
const CAM_MARGIN_Y = 4 * T;
const LIGHT_RADIUS = 92;               // how far you can see around yourself in the dark (px)
const TORCH_RANGE = 340;               // torch beam length (px, ~8.5 tiles)
const TORCH_HALF_ANGLE = Math.PI / 8;  // 22.5° either side
const SCROLL_START_DELAY = 120;        // frames of "GET READY" before an auto-scroll level starts moving
const TILE_LAMP = 14;                  // lamp lying on the floor — walk over it to pick it up
const TILE_LAMP_LIT = 15;              // lamp you've put down — lights its area for good (Space picks it up again)
const LAMP_RADIUS = 150;               // how far a placed lamp lights (px, ~3.75 tiles)
