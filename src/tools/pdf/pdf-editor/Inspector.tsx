import { Droplet, FileText, RotateCcw, RotateCw, Settings2 } from "lucide-react";
import type { ReactNode } from "react";
import type { Size } from "#/engines/page-marks";
import { pointsToMm } from "#/engines/pdf-page-geometry";
import { formatNumber } from "#/lib/format";
import { Button, NumberInput, Toggle } from "#/ui";
import { roundedSize, type CropSides } from "./studio";
import { s } from "./strings";

export interface InspectorProps {
  page: number;
  pageCount: number;
  shown: Size | null;
  crop: CropSides;
  onCropChange: (next: CropSides) => void;
  cropAll: boolean;
  onCropAllChange: (next: boolean) => void;
  onApplyCrop: () => void;
  onRotate: (direction: -1 | 1) => void;
  busy?: boolean;
  onOpenHeaderFooter: () => void;
  onOpenWatermark: () => void;
  onOpenProperties: () => void;
  children?: ReactNode;
}

export function Inspector(props: InspectorProps) {
  const size = props.shown ? roundedSize(props.shown) : null;
  const mm = props.shown
    ? {
        width: pointsToMm(props.shown.width),
        height: pointsToMm(props.shown.height),
      }
    : null;
  return (
    <aside
      aria-label={s.inspectorLabel}
      className="flex w-full shrink-0 flex-col gap-4 overflow-y-auto border-t border-line bg-surface p-3 lg:w-[19rem] lg:border-t-0 lg:border-l"
    >
      {props.children ? <div>{props.children}</div> : null}

      <section aria-labelledby="inspector-page-title">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 id="inspector-page-title" className="label-caps">
            {s.inspectorPageSection}
          </h3>
          <span className="font-mono text-2xs text-ink-soft tabular">
            {s.pageLabel(props.page, props.pageCount)}
          </span>
        </div>
        {size && mm ? (
          <div className="mb-2 flex flex-col gap-0.5 font-mono text-2xs text-ink-soft tabular">
            <span>
              {s.pageSizePt(formatNumber(size.width, 1), formatNumber(size.height, 1))}
            </span>
            <span>{s.pageSizeMm(formatNumber(mm.width, 1), formatNumber(mm.height, 1))}</span>
          </div>
        ) : null}
        <div role="group" aria-label={s.menuPage} className="mb-3 flex gap-1">
          <Button
            size="sm"
            icon={<RotateCcw aria-hidden="true" />}
            disabled={props.busy}
            onClick={() => props.onRotate(-1)}
            className="flex-1"
          >
            {s.rotateLeftShort}
          </Button>
          <Button
            size="sm"
            icon={<RotateCw aria-hidden="true" />}
            disabled={props.busy}
            onClick={() => props.onRotate(1)}
            className="flex-1"
          >
            {s.rotateRightShort}
          </Button>
        </div>
        <div className="flex flex-col gap-2 rounded-md border border-line bg-sunken/40 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[13px] font-medium text-ink">{s.cropBoxLabel}</h4>
            <span className="text-2xs text-ink-faint">{s.cropUnitMm}</span>
          </div>
          <p className="text-2xs text-ink-faint">{s.cropHint}</p>
          <div className="grid grid-cols-2 gap-2">
            <NumberInput
              id="crop-top"
              label={s.cropTop}
              value={props.crop.top}
              min={0}
              step={1}
              unit={s.cropUnitMm}
              disabled={props.busy}
              onChange={(next) => props.onCropChange({ ...props.crop, top: next })}
            />
            <NumberInput
              label={s.cropRight}
              value={props.crop.right}
              min={0}
              step={1}
              unit={s.cropUnitMm}
              disabled={props.busy}
              onChange={(next) => props.onCropChange({ ...props.crop, right: next })}
            />
            <NumberInput
              label={s.cropBottom}
              value={props.crop.bottom}
              min={0}
              step={1}
              unit={s.cropUnitMm}
              disabled={props.busy}
              onChange={(next) => props.onCropChange({ ...props.crop, bottom: next })}
            />
            <NumberInput
              label={s.cropLeft}
              value={props.crop.left}
              min={0}
              step={1}
              unit={s.cropUnitMm}
              disabled={props.busy}
              onChange={(next) => props.onCropChange({ ...props.crop, left: next })}
            />
          </div>
          <Toggle
            label={s.cropAllPages}
            checked={props.cropAll}
            disabled={props.busy}
            onChange={props.onCropAllChange}
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={props.busy}
            onClick={props.onApplyCrop}
          >
            {s.cropApply}
          </Button>
        </div>
      </section>

      <section aria-labelledby="inspector-document-title" className="border-t border-line pt-3">
        <h3 id="inspector-document-title" className="label-caps mb-2">
          {s.documentSection}
        </h3>
        <div className="flex flex-col gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            icon={<FileText aria-hidden="true" />}
            onClick={props.onOpenHeaderFooter}
            disabled={props.busy}
            className="w-full justify-start"
          >
            {s.headerFooterAction}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Droplet aria-hidden="true" />}
            onClick={props.onOpenWatermark}
            disabled={props.busy}
            className="w-full justify-start"
          >
            {s.watermarkAction}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Settings2 aria-hidden="true" />}
            onClick={props.onOpenProperties}
            disabled={props.busy}
            className="w-full justify-start"
          >
            {s.propertiesAction}
          </Button>
        </div>
      </section>
    </aside>
  );
}
