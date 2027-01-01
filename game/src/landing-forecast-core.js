/** Binds the landing forecast to the live simulator. */
import { bindLandingForecast, simulateLandingForecast } from './ai/landing-forecast.js';
import { inlayTilesForState } from './lacquer-inlay-ice.js';
import { predictShotTrajectory } from './physics-core.js';

bindLandingForecast({ predictShotTrajectory, inlayTilesForState });

export { simulateLandingForecast };
