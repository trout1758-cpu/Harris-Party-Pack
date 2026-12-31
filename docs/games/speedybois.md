# Speedy Bois

*Part of the [Harris Party Pack](../../README.md).*

A running race for up to **6** around a looping track seen from the side. The camera follows whoever is in front. **Leave the screen and you're out**; the last runner left wins the round, and the first to win enough rounds (3 unless changed) wins the match. Same kind of game as SpeedRunners, with our own characters, tracks, items and art.

## Your runner

Everyone designs their own masked hero on their phone: mask, ears or horns, eyes, jaw, mouth, hair, hat, suit, shoes, emblem (or a number), belt, build, a cape or other gear, a speed trail and a victory move, all in any of 23 colors. It shows on the big screen as it changes. The phone keeps it (`sb-look2`), and the big screen remembers it for that player too (`sb-looks2`), so it comes back every time.

## The look

A polished comic: a sunset city of brick, cranes and water towers, floors seen a little from above with a hazard stripe along the edge, glowing blue pads and ropes, and athletic masked heroes with soft shading under dark outlines. It follows two pictures Nathan picked (2026-12-31); every hero, emblem, place and item is our own design. Titles, names and numbers are in Bangers, on slanted navy plates with a light blue edge. `LOOK.draw` takes a `rim` color: a thin light outline that keeps dark suits readable.

During a race each runner has a card (portrait, place, item, and a bar that fills with rounds won), and a strip shows the lap, the time and how far round everyone is.

## Moves

| | Phone, held sideways | Switch / Xbox / PlayStation | Keyboard (J joins) |
| --- | --- | --- | --- |
| Run | left side: stick | left stick, D-pad | A, D |
| Jump (hold: higher; off a floor or a wall with a bumpy white edge, then once more in mid-air; hold into that wall: slide down it slowly; jump there: kick off) | Jump | bottom button | W, Space |
| Slide (under low walls, faster downhill, ducks a Swap Claw) | Slide | left shoulder or trigger, stick down | S |
| Grapple (hold on to ceilings with a white line, let go on the way up) | Grapple | left button, right shoulder or trigger | K |
| Item | Item | right or top button | L |

- A thumb can roll from one button to the next without lifting.
- The controller is laid out sideways even when the phone's rotation is locked.
- **Game controllers** are paired with the device running the pack, and join by pressing any button in the lobby. There, up and down pick a part of the hero, left and right change it, the top button makes a random one, the right button leaves and **+** starts.

### How the movement was tuned

Nathan sent nine recordings of SpeedRunners (2026-12-31) to match. Runners were tracked against the platforms frame by frame, taking one crate as one tile: a run of about 12.5 tiles a second that takes more than half a second to build, a full jump of about 4 tiles that lasts about a second, falling at 30 tiles/s², wall kicks that gain nearly 4 tiles, swings at about 16 tiles a second on ropes of up to 13. `C` in `js/world.js` holds the numbers. A second jump in mid-air, about 3 tiles high; a floor, a marked wall or the rope gives it back. It never slows a runner who is rising faster, so it can't spoil a spring.

White marks what can be used, as in the original: `Track.grips` decides which walls can be jumped off (three tiles or taller), and the picture and the rules both ask it.

## A round

- The frame starts to close in after the first runner is out, or after 40 seconds. After two minutes whoever is in front wins.
- Below and above the screen there's a moment to catch up, since springs throw the leader up fast. At the sides there isn't.
- Floor switches shut a gate behind you for a few seconds; the way over the top is always open.
- Laser beams, bananas, crates, the missile and the wrecking ball knock a runner down for a second. After that nothing can for a moment.
- A phone that drops out never stops the race: the CPU runs for it until it's back. Someone who joins during a match is in from the next round.

## Items

One at a time, from the glowing ? cubes. Runners at the back get the stronger ones.

| Item | What it does |
| --- | --- |
| Banana Peel | Drops behind you |
| Decoy Crates | Three crates to drop, one press each |
| Homing Missile | Follows the track to the next runner ahead; walls and quick turns can lose it |
| Turbo Serum | A burst of speed |
| Swap Claw | Grabs the next runner ahead and swaps places; a slide ducks it |
| Remote Bomb | Drop it, press again to set it off: pushes everyone near, you too |
| Shockwave | Shoves everyone near you, and clears crates, peels, missiles and wrecking balls |
| Freeze Ray | Freezes runners in front of you |
| Wrecking Ball | Rolls ahead and knocks everyone down |
| Getaway Car (rare) | Fast, and nothing can stop you |

## Tracks

Gargoyle Heights (rooftops and an alley), Doomsday Lair and Midnight Museum, or **Surprise me** for a different one each round. To add one, copy one in `js/tracks.js`: tracks are dug out of solid ground on a grid, with a `route` the race is measured along. The tests run CPU runners round every track, so one that can't be finished fails.

## Files

```
js/world.js    the race: running, jumping, the grapple, items, the camera, who's out (no screen, no sound)
js/tracks.js   the tracks
js/bot.js      CPU runners
js/look.js     every part of a runner, and drawing them, about seven heads tall (phones use it too)
js/scene.js    the places: skies, walls, floors and props, painted once in pieces and kept
js/render.js   the picture (canvas 2D): runners, pads, items and their art
js/pads.js     game controllers and the keyboard
js/sound.js    sound effects, made with Web Audio     js/songs.js  the music
js/tv.js       the big screen: lobby, rounds, scores
pad/           the phone
```

The phone sends its stick and buttons as 6 bytes (`S`, stick, what's held, and a count of presses for jump, grapple and item, so a quick tap can't get lost); everything else is JSON.
