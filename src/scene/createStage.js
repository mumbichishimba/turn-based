import * as THREE from 'three';

/**
 * Builds the studio floor, inlaid tiled board, and sculpted interactive pieces.
 * @param {THREE.Scene} scene
 */
export function createStage(scene) {
  const root = new THREE.Group();
  scene.add(root);

  const wireableMaterials = [];
  const interactiveMeshes = [];

  // Seamless studio floor catching soft shadows
  const floorGeometry = new THREE.CircleGeometry(28, 64);
  const floorMaterial = new THREE.MeshStandardMaterial({
    color: 0xece7de,
    roughness: 0.94,
    metalness: 0.0,
  });
  const floor = new THREE.Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // Sculpted stone board plinth
  const plinthGroup = new THREE.Group();
  root.add(plinthGroup);

  const baseMaterial = new THREE.MeshStandardMaterial({
    color: 0xd9d1c3,
    roughness: 0.78,
    metalness: 0.04,
  });
  wireableMaterials.push(baseMaterial);

  const plinthBase = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.26, 5.6),
    baseMaterial
  );
  plinthBase.position.y = 0.13;
  plinthBase.castShadow = true;
  plinthBase.receiveShadow = true;
  plinthGroup.add(plinthBase);

  // Subtle 5x5 inlaid ceramic board tiles
  const tileLightMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    roughness: 0.62,
    metalness: 0.02,
  });
  const tileWarmMat = new THREE.MeshStandardMaterial({
    color: 0xe3dacb,
    roughness: 0.68,
    metalness: 0.02,
  });
  wireableMaterials.push(tileLightMat, tileWarmMat);

  const tileGeo = new THREE.BoxGeometry(0.96, 0.08, 0.96);
  const gridSize = 5;
  const offset = (gridSize - 1) / 2;

  for (let row = 0; row < gridSize; row += 1) {
    for (let col = 0; col < gridSize; col += 1) {
      const isWarm = (row + col) % 2 === 1;
      const tile = new THREE.Mesh(tileGeo, isWarm ? tileWarmMat : tileLightMat);
      tile.position.set(col - offset, 0.29, row - offset);
      tile.receiveShadow = true;
      tile.castShadow = true;
      tile.userData = {
        label: `Tile (${col + 1}, ${row + 1})`,
        kind: 'tile',
        baseY: 0.29,
      };
      plinthGroup.add(tile);
      interactiveMeshes.push(tile);
    }
  }

  // Centerpiece: levitating brushed-brass torus knot
  const brassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xc89b54,
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.35,
    clearcoatRoughness: 0.2,
  });
  wireableMaterials.push(brassMaterial);

  const centerpiece = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.58, 0.17, 160, 28),
    brassMaterial
  );
  centerpiece.position.set(0, 1.55, 0);
  centerpiece.castShadow = true;
  centerpiece.receiveShadow = true;
  centerpiece.userData = {
    label: 'Brass Knot',
    kind: 'piece',
    baseY: 1.55,
  };
  root.add(centerpiece);
  interactiveMeshes.push(centerpiece);

  // Subtle brass ring resting beneath the centerpiece
  const haloRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.86, 0.022, 16, 64),
    brassMaterial
  );
  haloRing.rotation.x = Math.PI / 2;
  haloRing.position.set(0, 0.35, 0);
  haloRing.receiveShadow = true;
  root.add(haloRing);

  // Four sculptural corner pieces with distinct PBR materials
  const pieceSpecs = [
    {
      label: 'Terracotta Monolith',
      geometry: new THREE.CylinderGeometry(0.24, 0.34, 1.05, 32),
      color: 0xb95c40,
      roughness: 0.64,
      metalness: 0.05,
      position: [-2, 0.855, -2],
      phase: 0.0,
    },
    {
      label: 'Obsidian Octahedron',
      geometry: new THREE.OctahedronGeometry(0.38, 0),
      color: 0x242629,
      roughness: 0.26,
      metalness: 0.35,
      position: [2, 0.88, -2],
      phase: 1.4,
    },
    {
      label: 'Sage Capsule',
      geometry: new THREE.CapsuleGeometry(0.24, 0.42, 12, 24),
      color: 0x5c7565,
      roughness: 0.46,
      metalness: 0.08,
      position: [-2, 0.82, 2],
      phase: 2.7,
    },
    {
      label: 'Alabaster Sphere',
      geometry: new THREE.IcosahedronGeometry(0.36, 2),
      color: 0xf7f3eb,
      roughness: 0.32,
      metalness: 0.02,
      position: [2, 0.72, 2],
      phase: 4.1,
    },
  ];

  const floatingPieces = pieceSpecs.map((spec) => {
    const material = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: spec.roughness,
      metalness: spec.metalness,
    });
    wireableMaterials.push(material);

    const mesh = new THREE.Mesh(spec.geometry, material);
    mesh.position.set(...spec.position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = {
      label: spec.label,
      kind: 'piece',
      baseY: spec.position[1],
      phase: spec.phase,
    };
    root.add(mesh);
    interactiveMeshes.push(mesh);
    return mesh;
  });

  // Selection highlight ring that snaps smoothly under the selected object
  const selectionRingMaterial = new THREE.MeshBasicMaterial({
    color: 0x1f1d1a,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
  });
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.48, 48),
    selectionRingMaterial
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.335;
  selectionRing.visible = false;
  root.add(selectionRing);

  let selectedMesh = null;
  let hoveredMesh = null;

  function setHovered(mesh) {
    hoveredMesh = mesh;
  }

  function setSelected(mesh) {
    selectedMesh = mesh;
    if (!mesh) {
      selectionRing.visible = false;
      return;
    }
    selectionRing.visible = true;
    selectionRing.position.set(mesh.position.x, 0.335, mesh.position.z);
  }

  function setWireframe(enabled) {
    for (const mat of wireableMaterials) {
      mat.wireframe = enabled;
    }
  }

  function update(delta, elapsed, isPaused) {
    if (!isPaused) {
      centerpiece.rotation.y += delta * 0.45;
      centerpiece.rotation.x = Math.sin(elapsed * 0.65) * 0.22;
      centerpiece.position.y =
        centerpiece.userData.baseY + Math.sin(elapsed * 1.4) * 0.08;

      for (const piece of floatingPieces) {
        const phase = piece.userData.phase;
        piece.rotation.y += delta * 0.3;
        piece.position.y =
          piece.userData.baseY + Math.sin(elapsed * 1.15 + phase) * 0.035;
      }
    }

    // Subtle tactile hover lift on tiles & scale response on pieces
    for (const mesh of interactiveMeshes) {
      const isHighlighted = mesh === hoveredMesh || mesh === selectedMesh;
      if (mesh.userData.kind === 'tile') {
        const targetY = mesh.userData.baseY + (isHighlighted ? 0.035 : 0);
        mesh.position.y = THREE.MathUtils.lerp(
          mesh.position.y,
          targetY,
          Math.min(1, delta * 12)
        );
      } else {
        const targetScale = isHighlighted ? 1.08 : 1.0;
        const s = THREE.MathUtils.lerp(
          mesh.scale.x,
          targetScale,
          Math.min(1, delta * 10)
        );
        mesh.scale.setScalar(s);
      }
    }

    if (selectedMesh) {
      selectionRing.position.x = selectedMesh.position.x;
      selectionRing.position.z = selectedMesh.position.z;
    }
  }

  return {
    root,
    interactiveMeshes,
    setHovered,
    setSelected,
    setWireframe,
    update,
  };
}
