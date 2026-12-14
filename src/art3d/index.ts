export {
  PetFactory,
  createPetMesh,
  createPetMeshById,
  createMysteryEggCritterMesh,
  createTrackPowerUpMesh,
  attachReadabilityRing,
  setReadabilityRingState,
  animatePet,
  type CreatePetMeshOptions,
} from './PetFactory';

export {
  SnowballMesh,
  type SnowballAttachmentInput,
  type SnowballAttachmentSpec,
} from './SnowballMesh';

export {
  BaseBuilder,
  BasePlotHandle,
  TopGifterStatueHandle,
  Top3PodiumHandle,
  type BaseInteractiveStationPositions,
  type BaseStationWorldPositions,
  type BaseSignboardOptions,
  type BaseVisualUpdateInput,
  type Top3PodiumEntry,
} from './BaseBuilder';

export {
  WorldBuilder,
  disposeObject3DTree,
  FragileWallHandle,
  PlazaBossHandle,
  CrystalGateHandle,
  WorldPortalHandle,
  WorldUnlockGateHandle,
  NorthWorldGateHandle,
  SkyIslandLodHandle,
  SkyColossusHandle,
  type BuiltWorldHandle,
  type UnifiedWorldHandle,
} from './WorldBuilder';

export {
  createSkyDome,
  type SkyDomeHandle,
} from './SkyDomeBuilder';

export {
  AvatarFactory,
  createBlockyAvatar,
  setAvatarPrestige,
  setBigHeadMode,
  updateAvatarAppearance,
  getPrestigeFollowerOffsets,
  animateAvatar,
  createThiefSnowBear,
  animateThiefBear,
  createRibbonTrapCage,
  type CreateAvatarOptions,
  type AvatarAnimState,
} from './AvatarFactory';
