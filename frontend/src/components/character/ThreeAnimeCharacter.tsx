import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface ThreeAnimeCharacterProps {
  timelineTime: number; // Current elapsed timeline time in seconds
  reducedMotion?: boolean;
}

export const ThreeAnimeCharacter: React.FC<ThreeAnimeCharacterProps> = ({
  timelineTime,
  reducedMotion = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFallback, setWebglFallback] = useState<boolean>(false);

  // References to animated 3D body parts
  const animRefs = useRef<{
    root: THREE.Group | null;
    head: THREE.Group | null;
    leftArm: THREE.Group | null;
    rightArm: THREE.Group | null;
    leftLeg: THREE.Group | null;
    rightLeg: THREE.Group | null;
    leftKnee: THREE.Group | null;
    rightKnee: THREE.Group | null;
  }>({
    root: null,
    head: null,
    leftArm: null,
    rightArm: null,
    leftLeg: null,
    rightLeg: null,
    leftKnee: null,
    rightKnee: null,
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Scene, Camera, Renderer
    const width = container.clientWidth || 360;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 1.3, 4.4);
    camera.lookAt(0, 0.95, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (err) {
      console.warn('WebGL unavailable for 3D character; rendering SVG fallback.', err);
      setWebglFallback(true);
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // 2. Lighting (Cinematic blue rim light + warm soft key light)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xfff5ea, 1.8);
    dirLight.position.set(3, 4, 3);
    dirLight.castShadow = true;
    scene.add(dirLight);

    // Cyan/Blue atmospheric rim light from behind
    const rimLight = new THREE.DirectionalLight(0x2563eb, 3.2);
    rimLight.position.set(-3, 2, -2);
    scene.add(rimLight);

    const blueFillLight = new THREE.PointLight(0x1e90ff, 2.0, 10);
    blueFillLight.position.set(1.5, 0.8, 1.5);
    scene.add(blueFillLight);

    // 3. Materials
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xffdfc4,
      roughness: 0.55,
      metalness: 0.05,
    });
    const capRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.45,
      metalness: 0.1,
    });
    const capVisorMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.4,
      metalness: 0.15,
    });
    const jacketMat = new THREE.MeshStandardMaterial({
      color: 0x374151, // dark grey zip-up jacket
      roughness: 0.6,
      metalness: 0.1,
    });
    const zipperMat = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.3,
      metalness: 0.8,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: 0x181c24, // dark slim pants
      roughness: 0.65,
      metalness: 0.05,
    });
    const sneakerMat = new THREE.MeshStandardMaterial({
      color: 0x64748b, // grey sneakers
      roughness: 0.5,
    });
    const soleMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc, // white soles
      roughness: 0.4,
    });
    const glassesMat = new THREE.MeshStandardMaterial({
      color: 0x0a0a0a, // black-framed glasses
      roughness: 0.2,
      metalness: 0.8,
    });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.25,
      roughness: 0.1,
      transmission: 0.9,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.7,
    });

    // 4. Character Model Construction (Stylized 3D Chibi Boy)
    const characterRoot = new THREE.Group();
    scene.add(characterRoot);
    animRefs.current.root = characterRoot;

    // --- TORSO (Dark grey zip-up jacket) ---
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.85, 0);
    characterRoot.add(torsoGroup);

    const torsoGeo = new THREE.CylinderGeometry(0.24, 0.2, 0.52, 16);
    const torsoMesh = new THREE.Mesh(torsoGeo, jacketMat);
    torsoMesh.castShadow = true;
    torsoGroup.add(torsoMesh);

    // Jacket Zipper line
    const zipperGeo = new THREE.BoxGeometry(0.025, 0.5, 0.03);
    const zipperMesh = new THREE.Mesh(zipperGeo, zipperMat);
    zipperMesh.position.set(0, 0, 0.22);
    torsoGroup.add(zipperMesh);

    // Jacket Collar
    const collarGeo = new THREE.TorusGeometry(0.21, 0.035, 8, 16);
    const collarMesh = new THREE.Mesh(collarGeo, jacketMat);
    collarMesh.position.set(0, 0.26, 0);
    collarMesh.rotation.x = Math.PI / 2;
    torsoGroup.add(collarMesh);

    // --- HEAD (Chibi anime proportions, cute spherical face) ---
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.32, 0);
    torsoGroup.add(headGroup);
    animRefs.current.head = headGroup;

    // Face mesh
    const faceGeo = new THREE.SphereGeometry(0.36, 24, 24);
    const faceMesh = new THREE.Mesh(faceGeo, skinMat);
    faceMesh.position.set(0, 0.26, 0);
    faceMesh.castShadow = true;
    headGroup.add(faceMesh);

    // Anime Hair bangs peeking out from cap
    const bangGeo = new THREE.ConeGeometry(0.08, 0.16, 4);
    for (let i = -2; i <= 2; i++) {
      const bang = new THREE.Mesh(bangGeo, hairMat);
      bang.position.set(i * 0.09, 0.32, 0.3);
      bang.rotation.x = -Math.PI / 3;
      bang.rotation.z = i * 0.15;
      headGroup.add(bang);
    }

    // --- RED BASEBALL CAP ---
    const capGroup = new THREE.Group();
    capGroup.position.set(0, 0.36, 0);
    headGroup.add(capGroup);

    // Crown of cap
    const capCrownGeo = new THREE.SphereGeometry(0.38, 20, 16, 0, Math.PI * 2, 0, Math.PI / 1.7);
    const capCrown = new THREE.Mesh(capCrownGeo, capRedMat);
    capGroup.add(capCrown);

    // Top button
    const capBtnGeo = new THREE.SphereGeometry(0.04, 10, 10);
    const capBtn = new THREE.Mesh(capBtnGeo, capVisorMat);
    capBtn.position.set(0, 0.37, 0);
    capGroup.add(capBtn);

    // Visor / Brim (pointing forward with downward curve)
    const visorGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.03, 16, 1, false, -Math.PI / 2.8, Math.PI / 1.4);
    const visorMesh = new THREE.Mesh(visorGeo, capVisorMat);
    visorMesh.position.set(0, -0.01, 0.16);
    visorMesh.rotation.x = 0.28;
    capGroup.add(visorMesh);

    // --- BLACK-FRAMED GLASSES ---
    const glassesGroup = new THREE.Group();
    glassesGroup.position.set(0, 0.24, 0.34);
    headGroup.add(glassesGroup);

    // Left and Right Frame Rims
    const rimGeo = new THREE.TorusGeometry(0.09, 0.018, 8, 16);
    const leftRim = new THREE.Mesh(rimGeo, glassesMat);
    leftRim.position.set(-0.13, 0, 0);
    glassesGroup.add(leftRim);

    const rightRim = new THREE.Mesh(rimGeo, glassesMat);
    rightRim.position.set(0.13, 0, 0);
    glassesGroup.add(rightRim);

    // Bridge between lenses
    const bridgeGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.09, 8);
    const bridgeMesh = new THREE.Mesh(bridgeGeo, glassesMat);
    bridgeMesh.rotation.z = Math.PI / 2;
    bridgeMesh.position.set(0, 0.01, 0);
    glassesGroup.add(bridgeMesh);

    // Lenses
    const lensGeo = new THREE.CircleGeometry(0.08, 16);
    const leftLens = new THREE.Mesh(lensGeo, lensMat);
    leftLens.position.set(-0.13, 0, 0.005);
    glassesGroup.add(leftLens);

    const rightLens = new THREE.Mesh(lensGeo, lensMat);
    rightLens.position.set(0.13, 0, 0.005);
    glassesGroup.add(rightLens);

    // Anime Eyes behind glasses
    const eyeWhiteGeo = new THREE.CapsuleGeometry(0.045, 0.03, 4, 8);
    const eyePupilGeo = new THREE.SphereGeometry(0.035, 8, 8);
    const eyePupilMat = new THREE.MeshBasicMaterial({ color: 0x1e3a8a });

    [-0.13, 0.13].forEach((xPos) => {
      const eyeWhite = new THREE.Mesh(eyeWhiteGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      eyeWhite.position.set(xPos, 0.23, 0.31);
      eyeWhite.rotation.z = Math.PI / 2;
      headGroup.add(eyeWhite);

      const pupil = new THREE.Mesh(eyePupilGeo, eyePupilMat);
      pupil.position.set(xPos + 0.01, 0.23, 0.33);
      headGroup.add(pupil);
    });

    // Cute blush dots
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.5 });
    [-0.18, 0.18].forEach((xPos) => {
      const blush = new THREE.Mesh(new THREE.CircleGeometry(0.04, 12), blushMat);
      blush.position.set(xPos, 0.17, 0.32);
      headGroup.add(blush);
    });

    // --- ARMS (Dark grey jacket sleeves + skin hands) ---
    // Left Arm (Swing arm)
    const leftArmGroup = new THREE.Group();
    leftArmGroup.position.set(-0.28, 0.2, 0);
    torsoGroup.add(leftArmGroup);
    animRefs.current.leftArm = leftArmGroup;

    const armGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.38, 12);
    const leftArmMesh = new THREE.Mesh(armGeo, jacketMat);
    leftArmMesh.position.set(0, -0.19, 0);
    leftArmGroup.add(leftArmMesh);

    const handGeo = new THREE.SphereGeometry(0.055, 10, 10);
    const leftHand = new THREE.Mesh(handGeo, skinMat);
    leftHand.position.set(0, -0.4, 0);
    leftArmGroup.add(leftHand);

    // Right Arm (Gesturing Arm)
    const rightArmGroup = new THREE.Group();
    rightArmGroup.position.set(0.28, 0.2, 0);
    torsoGroup.add(rightArmGroup);
    animRefs.current.rightArm = rightArmGroup;

    const rightArmMesh = new THREE.Mesh(armGeo, jacketMat);
    rightArmMesh.position.set(0, -0.19, 0);
    rightArmGroup.add(rightArmMesh);

    const rightHand = new THREE.Mesh(handGeo, skinMat);
    rightHand.position.set(0, -0.4, 0);
    rightArmGroup.add(rightHand);

    // --- LEGS (Dark slim pants + grey sneakers) ---
    // Left Leg
    const leftLegGroup = new THREE.Group();
    leftLegGroup.position.set(-0.11, 0.6, 0);
    characterRoot.add(leftLegGroup);
    animRefs.current.leftLeg = leftLegGroup;

    const thighGeo = new THREE.CylinderGeometry(0.075, 0.065, 0.32, 12);
    const leftThigh = new THREE.Mesh(thighGeo, pantsMat);
    leftThigh.position.set(0, -0.16, 0);
    leftLegGroup.add(leftThigh);

    const leftKneeGroup = new THREE.Group();
    leftKneeGroup.position.set(0, -0.32, 0);
    leftLegGroup.add(leftKneeGroup);
    animRefs.current.leftKnee = leftKneeGroup;

    const calfGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.32, 12);
    const leftCalf = new THREE.Mesh(calfGeo, pantsMat);
    leftCalf.position.set(0, -0.16, 0);
    leftKneeGroup.add(leftCalf);

    // Left Sneaker
    const leftShoe = new THREE.Group();
    leftShoe.position.set(0, -0.32, 0.04);
    leftKneeGroup.add(leftShoe);

    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.22), sneakerMat);
    leftShoe.add(shoeUpper);
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.03, 0.23), soleMat);
    shoeSole.position.set(0, -0.05, 0);
    leftShoe.add(shoeSole);

    // Right Leg
    const rightLegGroup = new THREE.Group();
    rightLegGroup.position.set(0.11, 0.6, 0);
    characterRoot.add(rightLegGroup);
    animRefs.current.rightLeg = rightLegGroup;

    const rightThigh = new THREE.Mesh(thighGeo, pantsMat);
    rightThigh.position.set(0, -0.16, 0);
    rightLegGroup.add(rightThigh);

    const rightKneeGroup = new THREE.Group();
    rightKneeGroup.position.set(0, -0.32, 0);
    rightLegGroup.add(rightKneeGroup);
    animRefs.current.rightKnee = rightKneeGroup;

    const rightCalf = new THREE.Mesh(calfGeo, pantsMat);
    rightCalf.position.set(0, -0.16, 0);
    rightKneeGroup.add(rightCalf);

    // Right Sneaker
    const rightShoe = new THREE.Group();
    rightShoe.position.set(0, -0.32, 0.04);
    rightKneeGroup.add(rightShoe);

    const rightShoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.22), sneakerMat);
    rightShoe.add(rightShoeUpper);
    const rightShoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.03, 0.23), soleMat);
    rightShoeSole.position.set(0, -0.05, 0);
    rightShoe.add(rightShoeSole);

    // Soft ground contact shadow plane
    const shadowGeo = new THREE.PlaneGeometry(1.0, 0.5);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.5,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, 0.02, 0);
    characterRoot.add(shadowMesh);

    // 5. Handle Resize
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // 6. Continuous Render Loop
    let animId: number;
    const animate = () => {
      renderer.render(scene, camera);
      animId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animId);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Drive animation based on timelineTime
  useEffect(() => {
    const { root, head, leftArm, rightArm, leftLeg, rightLeg, leftKnee, rightKnee } =
      animRefs.current;
    if (!root) return;

    if (reducedMotion) {
      // Reduced motion: skip walk, immediately put in final stop and gesture pose
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0.45, 0);
      if (rightArm) {
        rightArm.rotation.set(-1.1, -0.4, 0.6); // welcoming gesture pointing toward card
      }
      if (leftArm) leftArm.rotation.set(0.1, 0, -0.1);
      if (leftLeg) leftLeg.rotation.set(0, 0, 0);
      if (rightLeg) rightLeg.rotation.set(0, 0, 0);
      if (leftKnee) leftKnee.rotation.set(0, 0, 0);
      if (rightKnee) rightKnee.rotation.set(0, 0, 0);
      if (head) head.rotation.set(0, -0.15, 0.05);
      return;
    }

    // Normal Timeline Progression:
    // 0.0s - 0.3s: Off-screen left, ready
    // 0.3s - 2.0s: Walks in from left to center-left
    // 2.0s+: Stops, turns toward card, gestures with right hand
    const walkStart = 0.3;
    const walkEnd = 2.0;

    if (timelineTime < walkStart) {
      // Hidden offscreen left
      root.position.set(-3.2, 0, 0);
      root.rotation.set(0, Math.PI / 2, 0); // facing right
    } else if (timelineTime <= walkEnd) {
      // WALKING IN PHASE (0.3s to 2.0s)
      const walkProgress = (timelineTime - walkStart) / (walkEnd - walkStart);
      // Smooth movement from -3.0 to 0.0
      const currentX = -3.0 + walkProgress * 3.0;
      root.position.set(currentX, 0, 0);
      root.rotation.set(0, Math.PI / 2, 0); // facing right while walking

      // Walk cycle kinematics
      const walkPhase = walkProgress * Math.PI * 8; // ~4 full strides
      const legSwing = Math.sin(walkPhase) * 0.45;
      const armSwing = -legSwing * 0.55;

      if (leftLeg) leftLeg.rotation.x = legSwing;
      if (rightLeg) rightLeg.rotation.x = -legSwing;
      if (leftKnee) leftKnee.rotation.x = Math.max(0, -Math.cos(walkPhase) * 0.5);
      if (rightKnee) rightKnee.rotation.x = Math.max(0, Math.cos(walkPhase) * 0.5);

      if (leftArm) leftArm.rotation.x = armSwing;
      if (rightArm) rightArm.rotation.x = -armSwing;

      // Vertical bobbing
      root.position.y = Math.abs(Math.sin(walkPhase * 2)) * 0.05;
      if (head) head.rotation.y = Math.sin(walkPhase) * 0.05;
    } else {
      // ARRIVED & GESTURING PHASE (2.0s+)
      const settleProgress = Math.min(1.0, (timelineTime - walkEnd) / 0.5);
      root.position.set(0, 0, 0);

      // Turn slightly toward the card (rotates from facing right Math.PI/2 to ~0.45 rad toward camera & card)
      const targetRotationY = 0.42;
      root.rotation.y = THREE.MathUtils.lerp(Math.PI / 2, targetRotationY, settleProgress);

      // Settle legs
      if (leftLeg) leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, settleProgress);
      if (rightLeg) rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, settleProgress);
      if (leftKnee) leftKnee.rotation.x = THREE.MathUtils.lerp(leftKnee.rotation.x, 0, settleProgress);
      if (rightKnee) rightKnee.rotation.x = THREE.MathUtils.lerp(rightKnee.rotation.x, 0, settleProgress);

      // Raise right hand into welcoming presentation gesture pointing to the card
      if (rightArm) {
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -1.15, settleProgress);
        rightArm.rotation.y = THREE.MathUtils.lerp(rightArm.rotation.y, -0.4, settleProgress);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, 0.65, settleProgress);
      }

      if (leftArm) {
        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0.05, settleProgress);
        leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, -0.15, settleProgress);
      }

      // Head tilts with cute friendly expression toward card
      if (head) {
        head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, -0.2, settleProgress);
        head.rotation.z = Math.sin((timelineTime - walkEnd) * 2) * 0.02; // subtle idle breathing
      }
    }
  }, [timelineTime, reducedMotion]);

  return (
    <div
      ref={mountRef}
      className="w-[280px] sm:w-[320px] h-[360px] sm:h-[420px] relative pointer-events-none flex items-center justify-center"
      aria-label="3D Anime Chibi Boy Walking Character"
    >
      {webglFallback && (
        <svg viewBox="0 0 220 300" className="w-56 h-72 drop-shadow-[0_12px_28px_rgba(0,217,245,0.28)]">
          {/* Floor shadow */}
          <ellipse cx="110" cy="278" rx="48" ry="10" fill="rgba(0,217,245,0.18)" />
          {/* Legs & Grey Sneakers */}
          <rect x="86" y="198" width="18" height="62" rx="9" fill="#1E293B" />
          <rect x="116" y="198" width="18" height="62" rx="9" fill="#1E293B" />
          <rect x="80" y="254" width="28" height="16" rx="7" fill="#94A3B8" />
          <rect x="112" y="254" width="28" height="16" rx="7" fill="#94A3B8" />
          {/* Dark Grey Zip-Up Jacket Torso */}
          <rect x="74" y="124" width="72" height="82" rx="22" fill="#334155" stroke="#475569" strokeWidth="2" />
          <line x1="110" y1="128" x2="110" y2="202" stroke="#00D9F5" strokeWidth="2.5" strokeDasharray="4 3" />
          {/* Arms (right arm raised welcoming toward card) */}
          <rect x="54" y="136" width="18" height="54" rx="9" fill="#334155" transform="rotate(10 63 145)" />
          <rect x="148" y="128" width="18" height="54" rx="9" fill="#334155" transform="rotate(-38 156 140)" />
          <circle cx="176" cy="118" r="9" fill="#FCD5B5" />
          {/* Chibi Head */}
          <circle cx="110" cy="84" r="42" fill="#FCD5B5" />
          {/* Dark Hair Bangs */}
          <path d="M 70 74 Q 110 46 150 74 Q 134 62 110 68 Q 86 62 70 74 Z" fill="#0F172A" />
          {/* Red Baseball Cap */}
          <path d="M 66 64 C 66 32, 154 32, 154 64 Z" fill="#DC2626" />
          <path d="M 96 60 L 166 66 C 166 72, 140 74, 96 68 Z" fill="#B91C1C" />
          {/* Black-Framed Glasses */}
          <rect x="78" y="76" width="26" height="18" rx="6" fill="rgba(15,23,42,0.25)" stroke="#0F172A" strokeWidth="3" />
          <rect x="116" y="76" width="26" height="18" rx="6" fill="rgba(15,23,42,0.25)" stroke="#0F172A" strokeWidth="3" />
          <line x1="104" y1="85" x2="116" y2="85" stroke="#0F172A" strokeWidth="3" />
          {/* Eyes & Smile */}
          <circle cx="91" cy="85" r="4" fill="#0F172A" />
          <circle cx="129" cy="85" r="4" fill="#0F172A" />
          <circle cx="92.5" cy="83.5" r="1.4" fill="#FFFFFF" />
          <circle cx="130.5" cy="83.5" r="1.4" fill="#FFFFFF" />
          <path d="M 101 104 Q 110 112 119 104" fill="none" stroke="#7C2D12" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
};
