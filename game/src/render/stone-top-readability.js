export function applyTopDownStoneReadability(THREE, stoneMesh, team) {
  if (!stoneMesh || !stoneMesh.add) return null;
  const previous = stoneMesh.getObjectByName ? stoneMesh.getObjectByName('top-down-readability') : null;
  if (previous && stoneMesh.remove) stoneMesh.remove(previous);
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

  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 1.22, 0.028, radius * 0.28),
    new THREE.MeshBasicMaterial({ color: '#FFFFFF' }),
  );
  handle.position.y = 0.15;
  handle.renderOrder = 8;
  handle.name = 'bright-handle';
  group.add(handle);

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
