// shots.js — deterministic screenshot poses (?shot=cover|cockpit|ring|landing).
// Each pose puts the Kestrel in a real moment of a real sortie — same flight model,
// same HUD — so the screenshots are honest renders of the game being played.
import { rad } from './world.js';
import { newPlane } from './flight.js';
import { newMission } from './missions.js';

export function shotPose(name) {
  switch (name) {
    case 'cockpit': {
      // On final for Kestrel Home, panel lit, strip and harbour ahead through the glass.
      const plane = newPlane({ pos: [40, 150, 1050], heading: 358, speed: 41, throttle: 0.34 });
      plane.pitch = rad(-4); plane.roll = rad(-3); plane.flaps = 0.5; plane.flapTarget = 0.5;
      plane.propAngle = 0.7; plane.fuel = 64; plane.vy = -2.6;
      const mission = newMission('rings');
      mission.time = 214; mission.score = 7240; mission.tookOff = true;
      mission.ringIndex = 8;
      mission.ringStates = mission.ringStates.map(() => 'done');
      return { plane, mission, cameraMode: 'cockpit', title: 'Ember Ring Run' };
    }
    case 'ring': {
      // Banking through the Gull Rock ring, lighthouse and harbour below.
      const plane = newPlane({ pos: [815, 264, -1246], heading: 88, speed: 63, throttle: 0.82, gear: false });
      plane.pitch = rad(3); plane.roll = rad(24); plane.propAngle = 1.9; plane.fuel = 78;
      const mission = newMission('rings');
      mission.ringIndex = 2; mission.time = 96; mission.score = 3650; mission.tookOff = true;
      mission.ringStates = ['done', 'done', 'active', 'todo', 'todo', 'todo', 'todo', 'todo'];
      mission.message = 'Ring 2 threaded — dead centre! +1280'; mission.messageT = 3;
      return { plane, mission, cameraMode: 'chase', title: 'Ember Ring Run' };
    }
    case 'landing': {
      // Short final over Tern Shoal: gear down, flaps full, strip filling the windscreen.
      const plane = newPlane({ pos: [905, 58, 1246], heading: 90, speed: 34, throttle: 0.3 });
      plane.pitch = rad(-2); plane.roll = rad(2); plane.flaps = 1; plane.flapTarget = 1;
      plane.propAngle = 2.6; plane.fuel = 19; plane.vy = -2.1;
      const mission = newMission('landing');
      mission.time = 158; mission.tookOff = true;
      return { plane, mission, cameraMode: 'chase', title: 'Short-Strip Landing' };
    }
    case 'cover':
    default: {
      // The cover: climbing out of Kestrel Home toward the first ember ring, islands
      // and evening sea spread out ahead, every instrument lit.
      const plane = newPlane({ pos: [8, 166, -372], heading: 4, speed: 58, throttle: 0.88, gear: false });
      plane.pitch = rad(6); plane.roll = rad(-11); plane.propAngle = 0.4; plane.fuel = 91;
      plane.vy = 5.8;
      const mission = newMission('rings');
      mission.time = 47; mission.score = 0; mission.tookOff = true;
      mission.ringStates[0] = 'active';
      return { plane, mission, cameraMode: 'chase', title: 'Ember Ring Run' };
    }
  }
}
export const SHOT_NAMES = ['cover', 'cockpit', 'ring', 'landing'];
