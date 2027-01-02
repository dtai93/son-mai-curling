/** House Cam measures + FIX4 item 0 tactical view: centimetre distance from each stone's edge to the button, plus a clean top-down house painted over the PiP (rings, team-coloured stones numbered 1/2/3, the three plan paths as gold/red/jade arrows with their win % bubbles placed past the arrow end, outside the rings, clear of stones/arrows/each other (FIX5 item 6), measure lines and the cm summary pill). The readable 2D tactics inside the 3D shot, restoring the information density of 193edd3. */

import { SHEET, PALETTE } from './config.js';
import {
  createHouseCam,
  HOUSE_PIP_RECT,
  HOUSE_CAM_HALF_HEIGHT_M,
  HOUSE_CAM_HALF_WIDTH_M,
  PLAN_ARROW_COLOURS,
  HOUSE_BUBBLE_GAP_PX,
} from './camera/house-cam.js';

const houseCam = createHouseCam({ SHEET, PALETTE });

export {
  HOUSE_PIP_RECT,
  HOUSE_CAM_HALF_HEIGHT_M,
  HOUSE_CAM_HALF_WIDTH_M,
  PLAN_ARROW_COLOURS,
  HOUSE_BUBBLE_GAP_PX,
};
export const {
  BUTTON,
  setHouseCamPlans,
  measureStoneCm,
  measureHouseStones,
  nearestTwoStones,
  measureLabel,
  houseMeasureSummary,
  housePipPxPerMetre,
  projectHousePip,
  housePipStoneRadiusPx,
  placeHouseCamBubbles,
  drawHouseCamOverlay,
} = houseCam;
