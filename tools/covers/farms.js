// Game of Farms: the red truck coming round the board at golden hour, the farms behind it.
'use strict';
module.exports = async (page) => {
  await page.waitForFunction('window.FARM3D_CREATE');
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); document.body.innerHTML = ''; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; document.body.appendChild(c);
    const SQ = 39; // the harvest moon corner
    const V = FARM3D_CREATE(c);
    const own = (o) => Object.assign({ hay: 1, wheat: 1, corn: 0, orchard: 0, cattle: 0, tractor: 0, harvester: 0 }, o);
    V.setPlayers([['Nathan', '#d8342a'], ['Emma', '#2f6fd6'], ['Lily', '#f2b632'], ['Joe', '#7a4fc0']].map(([name, color]) => ({ name, color })));
    V.setFarm(0, own({ hay: 2, wheat: 2, corn: 1, orchard: 1, cattle: 20, tractor: 1, harvester: 1 }));
    V.setFarm(1, own({ hay: 2, corn: 2, cattle: 20, tractor: 1 }));
    V.setFarm(2, own({ wheat: 3, orchard: 2, cattle: 10 }));
    V.setFarm(3, own({ hay: 3, cattle: 20, harvester: 1 }));
    V.setRidges([{ color: '#d8342a' }, null, { color: '#2f6fd6' }, null]);
    [SQ, 20, 15, 33].forEach((p, i) => { V.setPos(i, p); V.season(i, { pos: 26, done: {} }, true); });
    // down by the road, looking up the board past the truck
    const cam = V.camera, at = cam.position.clone().set(0, 0, 0), t = V.squarePos(SQ);
    const out = at.clone().set(Math.sign(t.x), 0, Math.sign(t.z));
    const from = at.clone().set(t.x + out.x * 2.3, 1.15, t.z + out.z * 2.6), to = at.clone().set(t.x - out.x * 0.7, 1.05, t.z - out.z * 1.2);
    const look = cam.lookAt.bind(cam);
    cam.position.copy = () => cam.position.set(from.x, from.y, from.z);
    cam.lookAt = () => look(to);
    V.wake(60);
  });
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    COVER.layer('background:linear-gradient(#f29a38, #ffc866 20%, #ffe6a8c0 34%, transparent 47%)');
    COVER.line('GAME OF', { y: 118, size: 96, font: "'Abril Fatface'", fill: 'linear-gradient(#ffffff, #ffeec4)', ink: '#5a1510', stroke: 20, deep: 10, deepColor: '#3a0c08', space: 0.08 });
    COVER.line('FARMS', { y: 205, size: 250, font: "'Abril Fatface'", fill: 'linear-gradient(#e8483a, #a8241c)', ink: '#fff4d8', stroke: 24, deep: 16, deepColor: '#5a1510' });
  });
};
