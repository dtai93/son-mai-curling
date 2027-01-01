export function applyTopDownStoneReadability(THREE, stoneMesh, team) {
  if (!stoneMesh || !stoneMesh.add) return null;
  const previous = stoneMesh.getObjectByName ? stoneMesh.getObjectByName('top-down-readability') : null;
  if (previous && stoneMesh.remove) {
    stoneMesh.remove(previous);
    previous.traverse((obj) => {
      if (obj.geometry && obj.geometry.dispose) obj.geometry.dispose();
      if (obj.material && obj.material.dispose) obj.material.dispose();
    });
  }
  const group = new THREE.Group();
  group.name = 'top-down-readability';
  const radius = readableStoneRadius();
  const color = teamColor(team || (stoneMesh.userData && stoneMesh.userData.team));

  const shadowRadii = [radius * 1.62, radius * 1.28, radius * 0.96];
  const shadowOpacity = [0.14, 0.24, 0.38];
  for (let i = 0; i < shadowRadii.length; i++) {
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(shadowRadii[i], 40),
      new THREE.MeshBasicMaterial({
        color: '#1A2430',
        transparent: true,
        opacity: shadowOpacity[i],
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.008 + i * 0.001;
    shadow.renderOrder = 2;
    shadow.name = 'contact-shadow';
    group.add(shadow);
  }

  const top = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.9, 40),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
  );
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.12;
  top.renderOrder = 6;
  top.name = 'lacquer-top';
  group.add(top);

  const outline = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.78, radius * 1.06, 48),
    new THREE.MeshBasicMaterial({ color: '#140C0A', side: THREE.DoubleSide }),
  );
  outline.rotation.x = -Math.PI / 2;
  outline.position.y = 0.124;
  outline.renderOrder = 7;
  outline.name = 'outline-ring';
  group.add(outline);

  const colors = handleColors(team || (stoneMesh.userData && stoneMesh.userData.team));
  // CapsuleGeometry lies along local Y. rotation.z = +90° lays that
  // axis along world -X, so the bar reads across the stone from above.
  const handle = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius * 0.14, radius * 0.86, 4, 10),
    new THREE.MeshBasicMaterial({ color: colors.bar }),
  );
  handle.rotation.z = Math.PI / 2;
  handle.position.y = 0.155;
  handle.renderOrder = 8;
  handle.name = 'bright-handle';
  group.add(handle);
  const grip = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.26, 16, 12),
    new THREE.MeshBasicMaterial({ color: colors.grip }),
  );
  grip.scale.y = 0.62;
  grip.position.y = 0.178;
  grip.renderOrder = 9;
  grip.name = 'handle-grip';
  group.add(grip);

  stoneMesh.add(group);
  return group;
}

import { TEAMS } from '../config.js';

/** True curling-stone radius (diameter 0.29 m) at 1.15×, the readability cap. */
export function readableStoneRadius() {
  return (0.29 / 2) * 1.15;
}

function teamColor(team) {
  const id = String(team || 'hong').toLowerCase();
  if (id === 'bach' || id === 'jade' || id === 'white') return TEAMS.bach.lacquer;
  return TEAMS.hong.lacquer;
}

function handleColors(team) {
  const id = String(team || 'hong').toLowerCase();
  if (id === 'bach' || id === 'jade' || id === 'white') return { bar: '#B8F0E0', grip: '#0C5C4C' };
  return { bar: '#FFC6D0', grip: '#8E1428' };
}
