// Settlers: one red settlement, cut out and huge, over the island it's built on.
'use strict';
module.exports = async (page) => {
  await page.waitForFunction('window.__settlers && __settlers.island');
  await page.evaluate(async () => {
    const { world, camera } = window.__settlers, { THREE } = world;
    const { shape } = await import('/games/settlers/js/view/pieces.js');
    camera.hold();
    world.scene.fog.near = 9; world.scene.fog.far = 26;
    world.scene.background = null; world.renderer.setClearColor('#8fd0e6');
    world.renderer.setPixelRatio(2); world.resize();
    const cam = world.camera;
    cam.fov = 40; cam.updateProjectionMatrix();
    cam.position.set(0, 6.4, 8.6); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0.6);
    world.wake(5);
    await new Promise((ok) => setTimeout(ok, 1500));
    const shot = document.createElement('canvas'); shot.width = innerWidth * 2; shot.height = innerHeight * 2;
    world.renderer.shadowMap.needsUpdate = true; world.renderer.render(world.scene, cam);
    shot.getContext('2d').drawImage(world.canvas, 0, 0, shot.width, shot.height);
    // the piece, as on the phone's Build screen: on its own, on a clear background
    const c = COVER.clear();
    const gl = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), alpha: true, antialias: true, preserveDrawingBuffer: true });
    gl.setSize(1800, 1800, false); gl.setClearColor(0, 0); gl.shadowMap.enabled = true;
    gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12;
    const scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#fff1d6', 3);
    sun.position.set(-3, 5, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.012; sun.shadow.radius = 5;
    Object.assign(sun.shadow.camera, { left: -0.8, right: 0.8, top: 0.8, bottom: -0.8, near: 1, far: 12 });
    const o = shape('settlement', '#d8342a', false);
    o.rotation.y = -34 * Math.PI / 180; o.updateMatrixWorld(true);
    scene.add(new THREE.HemisphereLight('#e4f1ff', '#7d7466', 1.6), sun, o);
    const s = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere()), lens = new THREE.PerspectiveCamera(26, 1, 0.1, 20), a = 14 * Math.PI / 180, d = s.radius / Math.sin(13 * Math.PI / 180);
    lens.position.copy(s.center).add(new THREE.Vector3(0, Math.sin(a) * d, Math.cos(a) * d)); lens.lookAt(s.center);
    gl.render(scene, lens);
    const g = c.getContext('2d');
    g.filter = 'blur(5px) saturate(1.15)'; g.drawImage(shot, -20, -20, c.width + 40, c.height + 40); g.filter = 'none';
    const glow = g.createRadialGradient(900, 1480, 100, 900, 1480, 1000); glow.addColorStop(0, '#fff3c8e0'); glow.addColorStop(0.5, '#ffdf9a50'); glow.addColorStop(1, '#ffdf9a00');
    g.fillStyle = glow; g.fillRect(0, 0, c.width, c.height);
    const top = g.createLinearGradient(0, 0, 0, 900); top.addColorStop(0, '#0b3a58f0'); top.addColorStop(0.55, '#0f5577b0'); top.addColorStop(1, '#0f557700'); g.fillStyle = top; g.fillRect(0, 0, c.width, 900);
    g.save(); g.translate(900, 2210); g.scale(1, 0.16); const sh = g.createRadialGradient(0, 0, 100, 0, 0, 760); sh.addColorStop(0, '#0a1c20c0'); sh.addColorStop(1, '#0a1c2000'); g.fillStyle = sh; g.fillRect(-900, -900, 1800, 1800); g.restore();
    g.drawImage(gl.domElement, -60, 600, 1920, 1920);
  });
  await page.evaluate(() => COVER.line('SETTLERS', { y: 140, size: 158, font: 'Bungee', fill: 'linear-gradient(#fff6cf, #ffcf6b 50%, #f09a2c)', ink: '#3b1a0c', stroke: 24, deep: 20, deepColor: '#6e2c12', space: -0.03 }));
};
