export {
  PetFactory,
  createPetMesh,
  createPetMeshById,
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
  type BaseSignboardOptions,
  type Top3PodiumEntry,
} from './BaseBuilder';

export {
  WorldBuilder,
  PlazaBossHandle,
  CrystalGateHandle,
  WorldPortalHandle,
  WorldUnlockGateHandle,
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
