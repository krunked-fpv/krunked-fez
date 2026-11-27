// ============================================================================
// krunked FEZ — WorldProvider & Orthographic 2.5D Spatial Map
// Implements WorldProvider from src/contracts/interfaces.ts.
// ZERO DOM, Three.js, Audio, or Math.random() usage.
// ============================================================================

import {
  FEZ_CONSTANTS,
  type AABB3,
  type CodeInput,
  type InputFrame,
  type InventoryState,
  type LevelDef,
  type OrthoViewpoint,
  type PuzzleState,
  type ResolvedTrile,
  type RuntimeEntity,
  type SimState,
  type TrileDef,
  type TrileInstance,
  type TrileSpatialMap,
  type Vec3,
  type WorldProvider,
} from '../contracts/index.ts';
import { ALL_TRILE_DEFS, getTrileDef } from '../data/triles.ts';
import { ALL_LEVELS, getLevel, hasLevel } from '../data/levels/index.ts';
import {
  collectItem,
  getTotalCubes,
  markHudCollect,
  recordOwlFound,
  recordRoomVisited,
  syncRoomCompletion,
  type CollectibleKind,
} from './progression.ts';
import {
  processCodeInput,
  registerBellHit,
  setDotMessage,
  updateWeightSwitches,
} from './puzzles.ts';

const EMPTY_COLUMN: readonly ResolvedTrile[] = Object.freeze([]);

const DIRECT_COLLECTIBLE_KINDS: ReadonlySet<string> = new Set<CollectibleKind>([
  'CubeShard',
  'GoldenCube',
  'AntiCube',
  'HeartCube',
  'SkeletonKey',
  'Artifact',
]);

function normZero(n: number): number {
  return n === 0 ? 0 : n;
}

function viewpointToYaw(vp: OrthoViewpoint): number {
  switch (vp) {
    case 'Front':
      return 0;
    case 'Right':
      return Math.PI * 0.5;
    case 'Back':
      return Math.PI;
    case 'Left':
      return -Math.PI * 0.5;
  }
}

function viewpointRightVec(vp: OrthoViewpoint): { x: number; z: number } {
  switch (vp) {
    case 'Front':
      return { x: 1, z: 0 };
    case 'Right':
      return { x: 0, z: -1 };
    case 'Back':
      return { x: -1, z: 0 };
    case 'Left':
      return { x: 0, z: 1 };
  }
}

function projectOrtho(
  vp: OrthoViewpoint,
  x: number,
  z: number,
): { lat: number; depth: number } {
  switch (vp) {
    case 'Front':
      return { lat: normZero(x), depth: normZero(z) };
    case 'Right':
      return { lat: normZero(-z), depth: normZero(x) };
    case 'Back':
      return { lat: normZero(-x), depth: normZero(-z) };
    case 'Left':
      return { lat: normZero(z), depth: normZero(-x) };
  }
}

function isNear3D(a: Vec3, b: Vec3, maxHoriz: number, maxVert: number): boolean {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const dy = Math.abs(a.y - b.y);
  return dx * dx + dz * dz <= maxHoriz * maxHoriz && dy <= maxVert;
}

export function buildSpatialMap(
  level: LevelDef,
  _pivotAngles?: Readonly<Record<string, number>>,
  runtimeEntities?: readonly RuntimeEntity[],
): TrileSpatialMap {
  // Collect coordinates of inactive destructible/crumbled blocks if any exist
  const disabledKeys = new Set<string>();
  if (runtimeEntities) {
    for (const ent of runtimeEntities) {
      if (
        !ent.active &&
        (ent.type === 'DestructibleWall' || ent.type === 'CrumbleBlock')
      ) {
        disabledKeys.add(
          `${normZero(Math.round(ent.pos.x))},${normZero(Math.floor(ent.pos.y))},${normZero(Math.round(ent.pos.z))}`,
        );
      }
    }
  }

  const exactMap = new Map<string, { instance: TrileInstance; def: TrileDef }>();
  const allEntries: { instance: TrileInstance; def: TrileDef }[] = [];

  const columns: Record<OrthoViewpoint, Map<string, ResolvedTrile[]>> = {
    Front: new Map(),
    Right: new Map(),
    Back: new Map(),
    Left: new Map(),
  };

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  const viewpoints: readonly OrthoViewpoint[] = ['Front', 'Right', 'Back', 'Left'];

  for (const instance of level.triles) {
    const ix = normZero(Math.round(instance.x));
    const iy = normZero(Math.floor(instance.y));
    const iz = normZero(Math.round(instance.z));
    const key = `${ix},${iy},${iz}`;

    if (disabledKeys.has(key)) {
      continue;
    }

    const def = getTrileDef(instance.trileId);
    const entry = { instance, def };
    exactMap.set(key, entry);
    allEntries.push(entry);

    if (ix < minX) minX = ix;
    if (iy < minY) minY = iy;
    if (iz < minZ) minZ = iz;
    if (ix > maxX) maxX = ix;
    if (iy > maxY) maxY = iy;
    if (iz > maxZ) maxZ = iz;

    for (const vp of viewpoints) {
      const { lat, depth } = projectOrtho(vp, ix, iz);
      const colKey = `${lat},${iy}`;
      let list = columns[vp].get(colKey);
      if (!list) {
        list = [];
        columns[vp].set(colKey, list);
      }
      list.push({ instance, def, depth });
    }
  }

  // Sort every column strictly front-to-back (descending depth: closest to camera first)
  for (const vp of viewpoints) {
    for (const list of columns[vp].values()) {
      if (list.length > 1) {
        list.sort((a, b) => b.depth - a.depth);
      }
    }
  }

  const bounds: AABB3 =
    allEntries.length > 0
      ? {
          min: { x: minX - 0.5, y: minY, z: minZ - 0.5 },
          max: { x: maxX + 0.5, y: maxY + 1, z: maxZ + 0.5 },
        }
      : {
          min: { x: 0, y: 0, z: 0 },
          max: { x: level.size.x, y: level.size.y, z: level.size.z },
        };

  return {
    bounds,
    get(x: number, y: number, z: number) {
      const ix = normZero(Math.round(x));
      const iy = normZero(Math.floor(y));
      const iz = normZero(Math.round(z));
      return exactMap.get(`${ix},${iy},${iz}`);
    },
    getColumn(vp: OrthoViewpoint, lateral: number, y: number): readonly ResolvedTrile[] {
      const ilat = normZero(Math.round(lateral));
      const iy = normZero(Math.floor(y));
      return columns[vp].get(`${ilat},${iy}`) ?? EMPTY_COLUMN;
    },
    allTriles() {
      return allEntries;
    },
  };
}

export function createInitialEntities(
  level: LevelDef,
  puzzleState: PuzzleState,
  inventory: InventoryState,
): RuntimeEntity[] {
  const result: RuntimeEntity[] = [];
  const existingIds = new Set<string>();

  for (const placement of level.entities) {
    const isDirectCollectible = DIRECT_COLLECTIBLE_KINDS.has(placement.type);
    const alreadyCollected =
      (isDirectCollectible && inventory.collectedIds.includes(placement.id)) ||
      (placement.type === 'Owl' &&
        placement.owlId !== undefined &&
        inventory.owls.includes(placement.owlId));

    const puzzleSolved =
      placement.puzzleId !== undefined &&
      puzzleState.solvedPuzzles.includes(placement.puzzleId);

    const chestOpened =
      placement.type === 'TreasureChest' &&
      placement.rewardId !== undefined &&
      inventory.collectedIds.includes(placement.rewardId);

    const runtime: RuntimeEntity = {
      id: placement.id,
      type: placement.type,
      pos: { x: placement.x, y: placement.y, z: placement.z },
      prevPos: { x: placement.x, y: placement.y, z: placement.z },
      vel: { x: 0, y: 0, z: 0 },
      homePos: { x: placement.x, y: placement.y, z: placement.z },
      face: placement.face ?? level.spawnViewpoint,
      active: !alreadyCollected,
      collected: alreadyCollected,
      opened: puzzleSolved || chestOpened,
      carried: false,
      grounded: true,
      timer: 0,
      stateValue: puzzleSolved || chestOpened ? 1 : 0,
      puzzleId: placement.puzzleId,
      rewardId: placement.rewardId,
      rewardKind: placement.rewardKind,
      artifactId: placement.artifactId,
      owlId: placement.owlId,
      dialogue: placement.dialogue,
      codeSequence: placement.codeSequence,
      targetFace: placement.targetFace,
      pivotGroupId: placement.pivotGroupId,
      phaseOffset: placement.phaseOffset ?? 0,
      clockHandKind: placement.clockHandKind,
    };

    result.push(runtime);
    existingIds.add(runtime.id);

    // If a puzzle was previously solved but its spawned reward wasn't picked up yet,
    // materialize the reward so the player never loses it across room transitions.
    if (
      puzzleSolved &&
      placement.rewardId &&
      placement.rewardKind &&
      !inventory.collectedIds.includes(placement.rewardId) &&
      !existingIds.has(placement.rewardId)
    ) {
      const rewardY =
        placement.type === 'WeightSwitch' ? placement.y + 1.5 : placement.y + 0.5;
      result.push({
        id: placement.rewardId,
        type: placement.rewardKind,
        pos: { x: placement.x, y: rewardY, z: placement.z },
        prevPos: { x: placement.x, y: rewardY, z: placement.z },
        vel: { x: 0, y: 0, z: 0 },
        homePos: { x: placement.x, y: rewardY, z: placement.z },
        face: placement.face ?? level.spawnViewpoint,
        active: true,
        collected: false,
        opened: false,
        carried: false,
        grounded: true,
        timer: 0,
        stateValue: 0,
        puzzleId: placement.puzzleId,
        artifactId: placement.artifactId,
        phaseOffset: 0,
      });
      existingIds.add(placement.rewardId);
    }
  }

  return result;
}

function updateThrownCrates(state: SimState, level: LevelDef): void {
  let spatial: TrileSpatialMap | null = null;
  const gravityStep =
    FEZ_CONSTANTS.GRAVITY * FEZ_CONSTANTS.TRILE_PHYSICS_SCALE * FEZ_CONSTANTS.SIM_DT;

  for (const ent of state.entities) {
    if (!ent.active || ent.carried) continue;
    if (ent.type !== 'PickupCrate' && ent.type !== 'HeavyCrate') continue;
    if (ent.grounded && ent.vel.x === 0 && ent.vel.y === 0 && ent.vel.z === 0) {
      continue;
    }

    if (!spatial) {
      spatial = buildSpatialMap(level, state.puzzleState.pivotAngles, state.entities);
    }

    ent.vel.y = Math.max(
      -FEZ_CONSTANTS.PICKUP_FALLING_SPEED_LIMIT,
      ent.vel.y - gravityStep,
    );
    ent.vel.x *= FEZ_CONSTANTS.AIR_FRICTION;
    ent.vel.z *= FEZ_CONSTANTS.AIR_FRICTION;

    const nextX = ent.pos.x + ent.vel.x;
    const nextZ = ent.pos.z + ent.vel.z;
    const nextY = ent.pos.y + ent.vel.y;

    // Horizontal wall stop
    const wallTile = spatial.get(nextX, Math.floor(ent.pos.y + 0.2), nextZ);
    if (wallTile && wallTile.def.collision === 'AllSides') {
      ent.vel.x = 0;
      ent.vel.z = 0;
    } else {
      ent.pos.x = nextX;
      ent.pos.z = nextZ;
    }

    // Ground landing check (detects crossing the integer top surface floorY + 1)
    if (ent.vel.y <= 0) {
      const floorY = Math.floor(nextY - 0.001);
      const below = spatial.get(ent.pos.x, floorY, ent.pos.z);
      const belowSolidTop =
        below !== undefined &&
        (below.def.collision === 'AllSides' ||
          below.def.collision === 'TopOnly' ||
          below.def.collision === 'TopNoStraightLedge');

      if (belowSolidTop && ent.pos.y >= floorY + 1 - 0.15 && nextY <= floorY + 1) {
        ent.pos.y = floorY + 1;
        ent.vel.x = 0;
        ent.vel.y = 0;
        ent.vel.z = 0;
        ent.grounded = true;
        continue;
      }
    }

    if (nextY < -8) {
      // Crate fell into void -> respawn cleanly at homePos so puzzle is never softlocked!
      ent.pos = { ...ent.homePos };
      ent.prevPos = { ...ent.homePos };
      ent.vel = { x: 0, y: 0, z: 0 };
      ent.grounded = true;
    } else {
      ent.pos.y = nextY;
      ent.grounded = false;
    }
  }
}

export function createWorldProvider(): WorldProvider {
  const provider: WorldProvider = {
    getLevel(roomId: string): LevelDef {
      return getLevel(roomId);
    },

    hasLevel(roomId: string): boolean {
      return hasLevel(roomId);
    },

    getAllLevels(): readonly LevelDef[] {
      return ALL_LEVELS;
    },

    getTrileDef(trileId: number): TrileDef {
      return getTrileDef(trileId);
    },

    getAllTrileDefs(): readonly TrileDef[] {
      return ALL_TRILE_DEFS;
    },

    buildSpatialMap(
      level: LevelDef,
      pivotAngles?: Readonly<Record<string, number>>,
      runtimeEntities?: readonly RuntimeEntity[],
    ): TrileSpatialMap {
      return buildSpatialMap(level, pivotAngles, runtimeEntities);
    },

    createInitialEntities(
      level: LevelDef,
      puzzleState: PuzzleState,
      inventory: InventoryState,
    ): RuntimeEntity[] {
      return createInitialEntities(level, puzzleState, inventory);
    },

    updateWorldTick(state: SimState, level: LevelDef, _input: InputFrame): void {
      const dt = FEZ_CONSTANTS.SIM_DT;

      // 1. Code buffer timeout (2.0s)
      if (state.puzzleState.codeTimeout > 0) {
        state.puzzleState.codeTimeout -= dt;
        if (state.puzzleState.codeTimeout <= 0) {
          state.puzzleState.codeTimeout = 0;
          state.puzzleState.codeBuffer = [];
        }
      }

      // 2. Speech bubble countdown
      if (state.puzzleState.activeSpeech) {
        state.puzzleState.activeSpeech.timer -= dt;
        if (state.puzzleState.activeSpeech.timer <= 0) {
          const nextIdx = state.puzzleState.activeSpeech.lineIndex + 1;
          if (nextIdx >= state.puzzleState.activeSpeech.lines.length) {
            state.puzzleState.activeSpeech = null;
          } else {
            state.puzzleState.activeSpeech.lineIndex = nextIdx;
            state.puzzleState.activeSpeech.timer = 4.0;
            state.events.push({
              type: 'dot_speak',
              speaker: state.puzzleState.activeSpeech.speaker,
              text: state.puzzleState.activeSpeech.lines[nextIdx] ?? '',
            });
          }
        }
      }

      // 3. Dot companion message countdown
      if (state.dot.messageTimer > 0) {
        state.dot.messageTimer -= dt;
        if (state.dot.messageTimer <= 0) {
          state.dot.messageTimer = 0;
          state.dot.speaking = false;
          state.dot.message = '';
        }
      }

      // 4. Sync carried crate position & entity timers
      for (const ent of state.entities) {
        ent.prevPos.x = ent.pos.x;
        ent.prevPos.y = ent.pos.y;
        ent.prevPos.z = ent.pos.z;

        if (ent.timer > 0) {
          ent.timer = Math.max(0, ent.timer - dt);
        }

        if (ent.carried && state.player.carryingEntityId === ent.id) {
          ent.pos.x = state.player.pos.x;
          ent.pos.y = state.player.pos.y + FEZ_CONSTANTS.PLAYER_BASE_SIZE.y + 0.05;
          ent.pos.z = state.player.pos.z;
          ent.vel.x = 0;
          ent.vel.y = 0;
          ent.vel.z = 0;
        }
      }

      // 5. Airborne thrown/dropped crate gravity & ground landing
      updateThrownCrates(state, level);

      // 6. Collectible pickup proximity check
      const playerCenter: Vec3 = {
        x: state.player.pos.x,
        y: state.player.pos.y + FEZ_CONSTANTS.PLAYER_BASE_SIZE.y * 0.5,
        z: state.player.pos.z,
      };

      let collectedAny = false;
      for (const ent of state.entities) {
        if (!ent.active || ent.collected) continue;
        if (!DIRECT_COLLECTIBLE_KINDS.has(ent.type)) continue;

        if (isNear3D(playerCenter, ent.pos, 0.95, 1.05)) {
          const res = collectItem(
            state,
            ent.id,
            ent.type as CollectibleKind,
            ent.pos,
            { artifactId: ent.artifactId, puzzleId: ent.puzzleId },
          );
          if (res.collected) {
            ent.collected = true;
            ent.active = false;
            collectedAny = true;
            if (ent.type === 'GoldenCube' || res.assembledCube) {
              state.player.action = 'CollectCube';
              state.player.actionTimer = 0.6;
            } else if (ent.type === 'AntiCube') {
              state.player.action = 'CollectAntiCube';
              state.player.actionTimer = 0.6;
            }
          }
        }
      }

      // 7. WeightSwitch pressure detection
      updateWeightSwitches(state);

      if (collectedAny) {
        syncRoomCompletion(state, level);
      }
    },

    tryInteract(state: SimState, level: LevelDef, input: InputFrame): boolean {
      // 0. Advance active dialogue speech bubble if open
      if (state.puzzleState.activeSpeech) {
        const speech = state.puzzleState.activeSpeech;
        const nextIdx = speech.lineIndex + 1;
        if (nextIdx >= speech.lines.length) {
          state.puzzleState.activeSpeech = null;
        } else {
          speech.lineIndex = nextIdx;
          speech.timer = 4.0;
          state.events.push({
            type: 'dot_speak',
            speaker: speech.speaker,
            text: speech.lines[nextIdx] ?? '',
          });
        }
        return true;
      }

      // 1. Throw or set down currently carried crate
      if (state.player.carryingEntityId) {
        const carried = state.entities.find(
          (e) => e.id === state.player.carryingEntityId,
        );
        state.player.carryingEntityId = null;
        state.player.carryingHeavy = false;

        if (carried) {
          carried.carried = false;
          carried.grounded = false;
          const right = viewpointRightVec(state.viewpoint);
          const dirX = right.x * state.player.facing;
          const dirZ = right.z * state.player.facing;

          if (input.moveY < -0.5) {
            // Gently place down in front of player
            carried.pos.x = state.player.pos.x + dirX * 0.75;
            carried.pos.y = state.player.pos.y + 0.05;
            carried.pos.z = state.player.pos.z + dirZ * 0.75;
            carried.vel.x = 0;
            carried.vel.y = 0;
            carried.vel.z = 0;
          } else {
            // Toss forward using FEZ_CONSTANTS.THROW_STRENGTH
            carried.pos.x = state.player.pos.x + dirX * 0.5;
            carried.pos.y = state.player.pos.y + 0.55;
            carried.pos.z = state.player.pos.z + dirZ * 0.5;
            carried.vel.x = dirX * FEZ_CONSTANTS.THROW_STRENGTH;
            carried.vel.y = FEZ_CONSTANTS.THROW_STRENGTH * 0.85;
            carried.vel.z = dirZ * FEZ_CONSTANTS.THROW_STRENGTH;
          }

          state.player.action = 'Throw';
          state.player.actionTimer = 0.22;
          state.events.push({
            type: 'throw_crate',
            pos: { ...carried.pos },
            heavy: carried.type === 'HeavyCrate',
          });
        }
        return true;
      }

      const pPos = state.player.pos;

      // 2. Doors (enter linked room)
      if (state.player.doorCooldown <= 0) {
        for (const door of level.doors) {
          const doorPos: Vec3 = { x: door.x, y: door.y, z: door.z };
          if (!isNear3D(pPos, doorPos, 1.45, 1.4)) continue;

          const isUnlocked =
            !door.locked || state.puzzleState.unlockedDoors.includes(door.id);

          if (!isUnlocked) {
            if (
              door.requiredCubes !== undefined &&
              getTotalCubes(state.inventory) >= door.requiredCubes
            ) {
              state.puzzleState.unlockedDoors.push(door.id);
            } else if (door.requiredCubes === undefined && state.inventory.keys > 0) {
              state.inventory.keys -= 1;
              state.puzzleState.unlockedDoors.push(door.id);
            } else {
              state.events.push({
                type: 'door_locked',
                pos: doorPos,
                requiredCubes: door.requiredCubes,
                needsKey: door.requiredCubes === undefined,
              });
              setDotMessage(
                state,
                door.requiredCubes !== undefined
                  ? `This door requires ${door.requiredCubes} cubes to unlock.`
                  : 'This door is locked! Find a Skeleton Key.',
                3.5,
              );
              return true;
            }
          }

          state.player.action = 'EnterDoor';
          state.player.actionTimer = 0.35;
          return provider.transitionToRoom(state, door.targetRoom, door.targetDoorId);
        }
      }

      // 3. Fez Awakening Pedestal
      for (const ent of state.entities) {
        if (!ent.active || ent.type !== 'FezPedestal') continue;
        if (!isNear3D(pPos, ent.pos, 1.5, 1.4)) continue;

        if (!state.player.fezAwakened) {
          state.player.fezAwakened = true;
          state.player.action = 'AwakenFez';
          state.player.actionTimer = 1.2;
          ent.opened = true;
          ent.stateValue = 1;
          state.events.push({ type: 'fez_awaken', pos: { ...ent.pos } });
          markHudCollect(state, 'THE FEZ AWAKENS!');
          const lines = ent.dialogue
            ? [...ent.dialogue]
            : [
                'The crimson Fez awakens!',
                'Rotate the 3rd dimension with Q / E or LB / RB!',
              ];
          state.puzzleState.activeSpeech = {
            speaker: 'DOT',
            lines,
            lineIndex: 0,
            timer: 4.5,
          };
          setDotMessage(state, lines[0] ?? 'The crimson Fez awakens!', 4.5);
        } else {
          setDotMessage(
            state,
            'Your Fez hums with dimensional energy. Rotate the world to reveal secrets!',
            3.5,
          );
        }
        return true;
      }

      // 4. Treasure Chests
      for (const ent of state.entities) {
        if (!ent.active || ent.opened || ent.type !== 'TreasureChest') continue;
        if (!isNear3D(pPos, ent.pos, 1.5, 1.4)) continue;

        ent.opened = true;
        ent.stateValue = 1;
        state.player.action = 'OpenChest';
        state.player.actionTimer = 0.6;

        const rewardKind = (ent.rewardKind ?? 'GoldenCube') as CollectibleKind;
        const rewardId = ent.rewardId ?? `chest_reward_${ent.id}`;

        state.events.push({
          type: 'open_chest',
          pos: { ...ent.pos },
          rewardKind,
        });
        collectItem(state, rewardId, rewardKind, ent.pos, {
          artifactId: ent.artifactId,
          puzzleId: ent.puzzleId,
        });
        syncRoomCompletion(state, level);
        return true;
      }

      // 5. Ancient 4-Face Bell
      for (const ent of state.entities) {
        if (!ent.active || ent.type !== 'Bell') continue;
        if (!isNear3D(pPos, ent.pos, 2.2, 2.2)) continue;

        state.player.action = 'HitBell';
        state.player.actionTimer = 0.35;
        registerBellHit(state, ent, state.viewpoint);
        return true;
      }

      // 6. Warp Gate Monolith
      for (const ent of state.entities) {
        if (!ent.active || ent.type !== 'WarpGate') continue;
        if (!isNear3D(pPos, ent.pos, 1.8, 1.8)) continue;

        const lines = ent.dialogue
          ? [...ent.dialogue]
          : ['Warp Gate attuned! Use the World Map to warp between unlocked gates.'];
        state.puzzleState.activeSpeech = {
          speaker: 'WARP GATE',
          lines,
          lineIndex: 0,
          timer: 4.0,
        };
        setDotMessage(state, lines[0] ?? 'Warp Gate attuned!', 4.0);
        return true;
      }

      // 7. Owls, Villagers, and Signposts
      for (const ent of state.entities) {
        if (!ent.active) continue;
        if (ent.type !== 'Villager' && ent.type !== 'Signpost' && ent.type !== 'Owl') {
          continue;
        }
        if (!isNear3D(pPos, ent.pos, 1.5, 1.4)) continue;

        if (ent.type === 'Owl' && ent.owlId) {
          recordOwlFound(state, ent.owlId, ent.pos);
          ent.collected = true;
          ent.active = false;
        }

        const speaker =
          ent.type === 'Villager'
            ? 'VILLAGER'
            : ent.type === 'Owl'
              ? 'ANCIENT OWL'
              : 'SIGNPOST';
        const lines = ent.dialogue ? [...ent.dialogue] : ['...'];
        state.puzzleState.activeSpeech = {
          speaker,
          lines,
          lineIndex: 0,
          timer: 4.2,
        };
        state.events.push({
          type: 'dot_speak',
          speaker,
          text: lines[0] ?? '...',
        });
        return true;
      }

      // 8. Pick up Crate (PickupCrate / HeavyCrate)
      for (const ent of state.entities) {
        if (!ent.active || ent.carried) continue;
        if (ent.type !== 'PickupCrate' && ent.type !== 'HeavyCrate') continue;
        if (!isNear3D(pPos, ent.pos, 1.45, 1.3)) continue;

        ent.carried = true;
        ent.grounded = false;
        state.player.carryingEntityId = ent.id;
        state.player.carryingHeavy = ent.type === 'HeavyCrate';
        state.player.action = 'Lift';
        state.player.actionTimer = 0.25;
        state.events.push({
          type: 'lift_crate',
          pos: { ...ent.pos },
          heavy: ent.type === 'HeavyCrate',
        });
        return true;
      }

      return false;
    },

    recordCodeInput(state: SimState, level: LevelDef, code: CodeInput): void {
      processCodeInput(state, level, code);
      syncRoomCompletion(state, level);
    },

    transitionToRoom(
      state: SimState,
      targetRoomId: string,
      targetDoorId?: string,
      overrideSpawn?: Vec3,
    ): boolean {
      if (!hasLevel(targetRoomId)) {
        return false;
      }

      const fromRoomId = state.roomId;
      const targetLevel = getLevel(targetRoomId);
      const matchedDoor = targetDoorId
        ? targetLevel.doors.find((d) => d.id === targetDoorId)
        : undefined;

      const landingPos: Vec3 = overrideSpawn
        ? { x: overrideSpawn.x, y: overrideSpawn.y, z: overrideSpawn.z }
        : matchedDoor
          ? { x: matchedDoor.x, y: matchedDoor.y, z: matchedDoor.z }
          : { x: targetLevel.spawn.x, y: targetLevel.spawn.y, z: targetLevel.spawn.z };

      const landingVp: OrthoViewpoint = matchedDoor
        ? matchedDoor.face
        : targetLevel.spawnViewpoint;
      const landingYaw = viewpointToYaw(landingVp);

      state.roomId = targetLevel.id;
      state.viewpoint = landingVp;
      state.targetViewpoint = landingVp;

      state.viewRotation.active = false;
      state.viewRotation.fromViewpoint = landingVp;
      state.viewRotation.toViewpoint = landingVp;
      state.viewRotation.fromYaw = landingYaw;
      state.viewRotation.toYaw = landingYaw;
      state.viewRotation.currentYaw = landingYaw;
      state.viewRotation.progress = 1;
      state.viewRotation.direction = 0;
      state.viewRotation.queue = [];

      state.player.pos = { ...landingPos };
      state.player.prevPos = { ...landingPos };
      state.player.vel = { x: 0, y: 0, z: 0 };
      state.player.lastSafePos = { ...landingPos };
      state.player.lastSafeViewpoint = landingVp;
      state.player.grounded = true;
      state.player.inBackground = false;
      state.player.onWater = false;
      state.player.submergedRatio = 0;
      state.player.carryingEntityId = null;
      state.player.carryingHeavy = false;
      state.player.climbTargetPos = null;
      state.player.ledgePos = null;
      state.player.ledgeFace = null;
      state.player.action = 'Idle';
      state.player.prevAction = 'Idle';
      state.player.actionTimer = 0;
      state.player.doorCooldown = 0.5;

      state.camera.center = {
        x: landingPos.x,
        y: landingPos.y + 1.5,
        z: landingPos.z,
      };
      state.camera.prevCenter = { ...state.camera.center };

      state.dot.pos = {
        x: landingPos.x - 0.85,
        y: landingPos.y + 1.35,
        z: landingPos.z,
      };
      state.dot.prevPos = { ...state.dot.pos };

      state.puzzleState.activeSpeech = null;
      state.puzzleState.codeBuffer = [];
      state.puzzleState.codeTimeout = 0;

      state.entities = createInitialEntities(
        targetLevel,
        state.puzzleState,
        state.inventory,
      );

      recordRoomVisited(state, targetLevel.id);
      state.worldMap.selectedRoomId = targetLevel.id;

      state.events.push({
        type: 'door_enter',
        fromRoom: fromRoomId,
        toRoom: targetLevel.id,
        isWarpGate: Boolean(matchedDoor?.isWarpGate),
      });
      markHudCollect(state, targetLevel.name.toUpperCase());

      return true;
    },

    isRoomCompleted(state: SimState, roomId: string): boolean {
      if (!hasLevel(roomId)) {
        return false;
      }
      return syncRoomCompletion(state, getLevel(roomId));
    },
  };

  return provider;
}
