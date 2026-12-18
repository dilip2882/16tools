import { defineStrings } from "@/lib/strings";

export const s = defineStrings("ui/pdf-place", {
  pageLabel: (page: number, total: number) => `Page ${page} of ${total}`,
  drawingPage: (page: number) => `Drawing page ${page}…`,
  pageFailed: "This page could not be drawn.",
  noCanvas: "This browser could not draw the page preview.",
  placement: (leftMm: number, bottomMm: number, widthMm: number) =>
    `Placement: ${leftMm} mm from left, ${bottomMm} mm from bottom, width ${widthMm} mm`,
  placementLabel: "Placement",
  resize: "Resize",
  keys: "Arrow keys move the placement. Hold Shift for larger steps.",
  imageKeys: "Drag to move, handles resize, arrow keys nudge. Hold Shift for larger steps.",
  openingImage: "Opening the image…",
  imagePlacement: (leftPct: number, topPct: number, widthPct: number) =>
    `Placement: ${leftPct}% from left, ${topPct}% from top, width ${widthPct}%`,
  openPdfFailed: "The PDF preview could not be opened.",
});
