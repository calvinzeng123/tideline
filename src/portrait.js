import * as THREE from "three";
import { createRescuer } from "./avatar.js";

export function showPortrait(canvas) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(32, 1, 0.03, 12);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const avatar = createRescuer(0);
  scene.add(avatar.root, new THREE.HemisphereLight(0xeaf4ff, 0x99938a, 1.65));
  const key = new THREE.DirectionalLight(0xffe3c1, 2.35),
    rim = new THREE.DirectionalLight(0xa8d9ed, 2.1);
  key.position.set(-3, 4, 4);
  rim.position.set(2, 2, -2);
  scene.add(key, rim);
  camera.position.set(0.03, 1.48, 2.13);
  camera.lookAt(0, 1.32, 0);
  let yaw = 0.12,
    lastX = 0,
    touch = null,
    then = 0,
    frame = 0,
    disposed = false;
  const life = new AbortController(),
    opts = { signal: life.signal };
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      touch = e.pointerId;
      lastX = e.clientX;
      canvas.setPointerCapture(touch);
    },
    opts,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId === touch) {
        yaw += (e.clientX - lastX) * 0.014;
        lastX = e.clientX;
      }
    },
    opts,
  );
  canvas.addEventListener(
    "lostpointercapture",
    () => {
      touch = null;
    },
    opts,
  );
  function resize() {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
  }
  const size = new ResizeObserver(resize);
  size.observe(canvas);
  resize();
  const idle = { alive: true, grounded: true };
  function draw(now) {
    if (disposed) return;
    if (now - then > 32) {
      avatar.update(Math.min(0.09, (now - then) / 1000), idle, 0);
      avatar.root.rotation.y = yaw;
      renderer.render(scene, camera);
      then = now;
    }
    frame = requestAnimationFrame(draw);
  }
  avatar.rigReady
    .then(() => {
      if (!disposed) {
        canvas.parentElement.classList.add("ready");
        frame = requestAnimationFrame(draw);
      }
    })
    .catch(() => {
      if (!disposed) canvas.parentElement.hidden = true;
    });
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    size.disconnect();
    life.abort();
    avatar.dispose();
    avatar.shadow.geometry.dispose();
    avatar.shadow.material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
