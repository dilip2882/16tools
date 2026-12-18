/**
 * Visual placement area: one PDF page that fills its stage, with one box on it
 * that can be dragged, resized and nudged. Coordinates are PDF points with the
 * origin at the bottom-left of the displayed page, plus anchor and offset
 * helpers for tools whose options are anchor based.
 */
export { PagePlacer } from "./PagePlacer";
export type { PageInfo, PagePlacerProps, PlacementChange, PreviewContext } from "./PagePlacer";
export { PlaceLayout } from "./PlaceLayout";
export type { PlaceLayoutProps } from "./PlaceLayout";

export { PlacementStage } from "./PlacementStage";
export type {
  PlacementStageProps,
  StageItem,
  StageLayerContext,
  StagePreviewContext,
} from "./PlacementStage";
export { ImagePlacer } from "./ImagePlacer";
export type { ImagePlacerProps } from "./ImagePlacer";
export { BitmapView } from "./BitmapView";
export type { BitmapViewProps } from "./BitmapView";
export { TextPreview } from "./TextPreview";
export type { TextPreviewProps } from "./TextPreview";

export {
  anchorOfPosition,
  fractionalRect,
  fractionsForTopLeft,
  fractionsOfRect,
  IMAGE_POSITIONS,
  imageToStage,
  nearestImagePosition,
  placementFromBox,
  placementOfRect,
  positionOfAnchor,
  positionedRect,
  resizeFactor,
  stageToImage,
} from "./image";
export type { BoxPlacement, ImagePosition } from "./image";

export {
  ALL_HANDLES,
  ANCHORS,
  CORNER_HANDLES,
  anchorToRect,
  clampRect,
  clampRectToPage,
  denormalizeRect,
  describeRect,
  displayedSize,
  EDGE_HANDLES,
  marginForRect,
  moveRect,
  neighborAnchor,
  normalizeRect,
  normalizeRotation,
  pageToScreenPoint,
  pageToViewPoint,
  rectFromSpec,
  resizeRect,
  screenToPagePoint,
  screenToViewPoint,
  snapRect,
  snapToAnchor,
  viewToPagePoint,
  viewToScreenPoint,
} from "./geometry";
export type {
  Anchor,
  AnchorSpec,
  Corner,
  EdgeHandle,
  Handle,
  NudgeDirection,
  NormalizedRect,
  PageBox,
  Point,
  Rect,
  ResizeOptions,
  Rotation,
  Size,
  SnapAnchorResult,
  SnapOptions,
  SnapResult,
} from "./geometry";

export { faceCss, fitLine, measureLine, rotatedBounds } from "./measure";
export type { FittedLine, MeasuredLine, TextFace } from "./measure";
