'use client';

import { useRef } from 'react';
import { Loader2, Pipette, RefreshCw } from 'lucide-react';
import { FONT_PROFILES, INK_PROFILES } from '@/lib/handwriting-renderer';
import type { StyleNeuralWeights } from '@/lib/neural-handwriting-model';
import { toPersianDigits } from '@/lib/persian-utils';
import type {
  BackdropId,
  CameraSettings,
  HandwritingFontId,
  HandwritingSettings,
  InkColorId,
  SheetHeaderInfo,
} from '@/lib/types';

interface StudioControlsProps {
  handwriting: HandwritingSettings;
  onHandwritingChange: (next: HandwritingSettings) => void;
  camera: CameraSettings;
  onCameraChange: (next: CameraSettings) => void;
  header: SheetHeaderInfo;
  onHeaderChange: (next: SheetHeaderInfo) => void;
  isMcq: boolean;
  styleModel: StyleNeuralWeights;
  isRetraining: boolean;
  onResetDefaults: () => void;
  onUploadHandwritingSample: (file: File) => void;
  onRetrainModel: (files: File[]) => void;
  onImportModel: (file: File) => void;
  onExportModel: () => void;
}

const INK_ORDER: Array<Exclude<InkColorId, 'custom'>> = ['pencil', 'bic-blue', 'navy', 'black'];
const FONT_ORDER: HandwritingFontId[] = [
  'mohammad',
  'student',
  'cursive',
  'fast',
  'neat',
  'classic',
];
const BACKDROPS: Array<{ id: BackdropId; label: string }> = [
  { id: 'desk', label: 'میز چوبی' },
  { id: 'sheet-only', label: 'فقط برگه' },
  { id: 'warm-paper', label: 'کاغذ گرم' },
  { id: 'dark-slate', label: 'زمینه تیره' },
];

export default function StudioControls({
  handwriting,
  onHandwritingChange,
  camera,
  onCameraChange,
  header,
  onHeaderChange,
  isMcq,
  styleModel,
  isRetraining,
  onResetDefaults,
  onUploadHandwritingSample,
  onRetrainModel,
  onImportModel,
  onExportModel,
}: StudioControlsProps) {
  const sampleInputRef = useRef<HTMLInputElement>(null);
  const retrainInputRef = useRef<HTMLInputElement>(null);
  const modelInputRef = useRef<HTMLInputElement>(null);

  const updateH = <K extends keyof HandwritingSettings>(key: K, value: HandwritingSettings[K]) => {
    onHandwritingChange({ ...handwriting, [key]: value });
  };

  const updateC = <K extends keyof CameraSettings>(key: K, value: CameraSettings[K]) => {
    onCameraChange({ ...camera, [key]: value });
  };

  const lossPoints = buildLossPolyline(styleModel.lossHistory);
  const initialLoss = styleModel.lossHistory[0] ?? styleModel.finalLoss;
  const finalLoss = styleModel.finalLoss || (styleModel.lossHistory[styleModel.lossHistory.length - 1] ?? 0);

  return (
    <div className="flex flex-col gap-5">
      {/* Neural Handwriting Engine Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-[#16202e]">شبکه عصبی دست‌خط من</h2>
          <button
            type="button"
            onClick={onResetDefaults}
            className="cursor-pointer text-xs text-[#516072] underline-offset-4 hover:text-[#16202e] hover:underline"
          >
            بازنشانی
          </button>
        </div>

        {/* Engine Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#efede7] p-1">
          <button
            type="button"
            onClick={() => updateH('renderEngine', 'neural')}
            className={`cursor-pointer rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              handwriting.renderEngine === 'neural'
                ? 'bg-white text-[#16202e] shadow-xs'
                : 'text-[#516072] hover:text-[#16202e]'
            }`}
          >
            شبکه عصبی (خط‌به‌خط)
          </button>
          <button
            type="button"
            onClick={() => updateH('renderEngine', 'font')}
            className={`cursor-pointer rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              handwriting.renderEngine === 'font'
                ? 'bg-white text-[#16202e] shadow-xs'
                : 'text-[#516072] hover:text-[#16202e]'
            }`}
          >
            فونت فارسی
          </button>
        </div>

        {/* Compact Training Stats & Live Loss Curve */}
        <div className="rounded-xl border border-[#e5e0d5] bg-[#faf9f6] p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-[#64748b]">منابع آموزش</span>
              <span className="font-semibold text-[#16202e] tabular-nums">
                {toPersianDigits(styleModel.stats.sourceCount)} دفتر ({toPersianDigits(styleModel.stats.pagesAnalyzed)} ص)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#64748b]">دور آموزش</span>
              <span className="font-semibold text-[#16202e] tabular-nums">
                {toPersianDigits(styleModel.epochsTrained)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#64748b]">پراکندگی زاویه</span>
              <span className="font-semibold text-[#16202e] tabular-nums">
                {toPersianDigits(styleModel.stats.slantSpreadDeg.toFixed(1))}°
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#64748b]">تغییر فشار</span>
              <span className="font-semibold text-[#16202e] tabular-nums">
                {toPersianDigits(Math.round(styleModel.stats.pressureVariance * 100))}٪
              </span>
            </div>
          </div>

          {styleModel.lossHistory.length >= 2 && (
            <div className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between text-[11px] text-[#64748b] tabular-nums">
                <span>منحنی خطای آموزش (MSE)</span>
                <span className="font-medium text-[#1d4ed8]">
                  {toPersianDigits(initialLoss.toFixed(3))} ← {toPersianDigits(finalLoss.toFixed(3))}
                </span>
              </div>
              <svg
                viewBox="0 0 220 42"
                aria-label="نمودار کاهش خطای آموزش شبکه عصبی"
                className="h-10 w-full rounded-md bg-white border border-[#eae5da]"
              >
                <polyline
                  fill="none"
                  stroke="#1d4ed8"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={lossPoints}
                />
              </svg>
            </div>
          )}

          <input
            ref={retrainInputRef}
            type="file"
            accept="image/*,application/pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length) onRetrainModel(files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={isRetraining}
            onClick={() => retrainInputRef.current?.click()}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#16202e] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1d4ed8] disabled:opacity-60"
          >
            {isRetraining ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isRetraining
                ? 'در حال استخراج و بازآموزی شبکه...'
                : 'افزودن نمونه و بازآموزی شبکه عصبی'}
            </span>
          </button>
          <input
            ref={modelInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportModel(file);
              e.target.value = '';
            }}
          />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onExportModel} className="rounded-lg border border-[#ddd9ce] bg-white px-2 py-2 text-xs font-medium text-[#16202e] hover:border-[#1d4ed8]">دانلود مدل آموزش‌دیده</button>
            <button type="button" onClick={() => modelInputRef.current?.click()} className="rounded-lg border border-[#ddd9ce] bg-white px-2 py-2 text-xs font-medium text-[#16202e] hover:border-[#1d4ed8]">واردکردن / ادامه آموزش</button>
          </div>
        </div>
      </section>

      <hr className="border-[#e8e4da]" />

      {/* Pen / Pencil Ink Selector */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-[#16202e]">نوع قلم و جوهر</h2>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {INK_ORDER.map((id) => {
            const prof = INK_PROFILES[id];
            const active = handwriting.inkColor === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => updateH('inkColor', id)}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#1d4ed8] bg-[#eff4ff] text-[#16202e]'
                    : 'border-[#e5e0d5] bg-white text-[#516072] hover:border-[#c7c2b6] hover:text-[#16202e]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                  style={{ backgroundColor: prof.swatch }}
                />
                <span className="truncate">{prof.label}</span>
              </button>
            );
          })}
        </div>

        {/* Upload handwriting sample to match ink color & student slant */}
        <input
          ref={sampleInputRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files[0]) onUploadHandwritingSample(files[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => sampleInputRef.current?.click()}
          className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-2 text-xs font-medium transition-colors ${
            handwriting.inkColor === 'custom'
              ? 'border-[#1d4ed8] bg-[#eff4ff] text-[#1d4ed8]'
              : 'border-[#c7c2b6] bg-[#faf9f6] text-[#334155] hover:border-[#1d4ed8] hover:text-[#1d4ed8]'
          }`}
        >
          {handwriting.inkColor === 'custom' ? (
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-full border border-black/20"
              style={{ backgroundColor: handwriting.customInkHex }}
            />
          ) : (
            <Pipette className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>
            {handwriting.inkColor === 'custom'
              ? 'رنگ جوهر از نمونه شما استخراج شد (تغییر)'
              : 'آپلود نمونه دست‌خط برای تطبیق رنگ جوهر'}
          </span>
        </button>
      </section>

      {/* Fallback Font Selector — shown only in font engine mode */}
      {handwriting.renderEngine === 'font' && (
        <>
          <hr className="border-[#e8e4da]" />
          <section className="space-y-2.5">
            <h2 className="text-[15px] font-semibold text-[#16202e]">سبک فونت فارسی (حالت جایگزین)</h2>
            <div className="space-y-1.5">
              {FONT_ORDER.map((id) => {
                const prof = FONT_PROFILES[id];
                const active = handwriting.fontId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      onHandwritingChange({
                        ...handwriting,
                        fontId: id,
                        slant: prof.defaultSlant,
                      })
                    }
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-right transition-colors ${
                      active
                        ? 'border-[#1d4ed8] bg-[#eff4ff]'
                        : 'border-transparent bg-[#f7f5f0] hover:border-[#ddd9ce]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#16202e]">{prof.label}</p>
                      <p className="truncate text-[11px] text-[#64748b]">{prof.desc}</p>
                    </div>
                    <span
                      style={{
                        fontFamily: prof.family,
                        color:
                          handwriting.inkColor === 'custom'
                            ? handwriting.customInkHex
                            : INK_PROFILES[handwriting.inkColor].primary,
                      }}
                      className="text-lg shrink-0 leading-none"
                    >
                      پاسخ درست
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      <hr className="border-[#e8e4da]" />

      {/* Handwriting sliders */}
      <section className="space-y-3.5">
        <h2 className="text-[15px] font-semibold text-[#16202e]">ظرافت نگارش و ریاضی</h2>

        <SliderField
          id="hw-naturalness"
          label="طبیعی‌بودن و لرزش دست"
          valueLabel={`${toPersianDigits(handwriting.naturalness)}٪`}
          min={0}
          max={100}
          step={2}
          value={handwriting.naturalness}
          onChange={(v) => updateH('naturalness', v)}
        />

        <SliderField
          id="hw-slant"
          label="شیب حرکت قلم"
          valueLabel={`${toPersianDigits(Math.round(handwriting.slant * 100))}%`}
          min={-0.22}
          max={0.14}
          step={0.01}
          value={handwriting.slant}
          onChange={(v) => updateH('slant', v)}
        />

        <SliderField
          id="hw-fontsize"
          label="اندازه خط"
          valueLabel={`${toPersianDigits(Math.round(handwriting.fontSize * 100))}٪`}
          min={0.72}
          max={1.32}
          step={0.04}
          value={handwriting.fontSize}
          onChange={(v) => updateH('fontSize', v)}
        />

        <SliderField
          id="hw-linespacing"
          label="فاصله خطوط"
          valueLabel={toPersianDigits(handwriting.lineSpacing.toFixed(2))}
          min={0.95}
          max={1.6}
          step={0.05}
          value={handwriting.lineSpacing}
          onChange={(v) => updateH('lineSpacing', v)}
        />

        {handwriting.renderEngine === 'neural' && (
          <SliderField
            id="hw-thickness"
            label="ضخامت نوک قلم"
            valueLabel={`${toPersianDigits(Math.round(handwriting.strokeThickness * 100))}٪`}
            min={0.7}
            max={1.45}
            step={0.05}
            value={handwriting.strokeThickness}
            onChange={(v) => updateH('strokeThickness', v)}
          />
        )}

        <SliderField
          id="hw-bleed"
          label="نفوذ جوهر در بافت کاغذ"
          valueLabel={`${toPersianDigits(handwriting.inkBleed)}٪`}
          min={0}
          max={100}
          step={2}
          value={handwriting.inkBleed}
          onChange={(v) => updateH('inkBleed', v)}
        />

        <div className="space-y-2 pt-1">
          <label className="flex cursor-pointer items-center justify-between text-xs text-[#334155]">
            <span>استفاده از ارقام فارسی (۱ ۲ ۳)</span>
            <input
              type="checkbox"
              checked={handwriting.usePersianDigits}
              onChange={(e) => updateH('usePersianDigits', e.target.checked)}
              className="h-4 w-4 rounded border-[#cbd5e1] accent-[#1d4ed8]"
            />
          </label>

          {handwriting.renderEngine === 'neural' && (
            <label className="flex cursor-pointer items-center justify-between text-xs text-[#334155]">
              <span>ادغام دونقطه‌های فارسی (ت، ق، ی)</span>
              <input
                type="checkbox"
                checked={handwriting.mergeDoubleDots}
                onChange={(e) => updateH('mergeDoubleDots', e.target.checked)}
                className="h-4 w-4 rounded border-[#cbd5e1] accent-[#1d4ed8]"
              />
            </label>
          )}

          {!isMcq && (
            <>
              <label className="flex cursor-pointer items-center justify-between text-xs text-[#334155]">
                <span>کسر خطی و رادیکال دست‌کشیده</span>
                <input
                  type="checkbox"
                  checked={handwriting.useStackedFractions}
                  onChange={(e) => updateH('useStackedFractions', e.target.checked)}
                  className="h-4 w-4 rounded border-[#cbd5e1] accent-[#1d4ed8]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between text-xs text-[#334155]">
                <span>کادر دور جواب نهایی (مثل دفتر)</span>
                <input
                  type="checkbox"
                  checked={handwriting.boxFinalAnswers}
                  onChange={(e) => updateH('boxFinalAnswers', e.target.checked)}
                  className="h-4 w-4 rounded border-[#cbd5e1] accent-[#1d4ed8]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between text-xs text-[#334155]">
                <span>خط‌خوردگی خیلی جزئی طبیعی</span>
                <input
                  type="checkbox"
                  checked={handwriting.addMinorCorrection}
                  onChange={(e) => updateH('addMinorCorrection', e.target.checked)}
                  className="h-4 w-4 rounded border-[#cbd5e1] accent-[#1d4ed8]"
                />
              </label>
            </>
          )}

          {isMcq && (
            <label className="flex cursor-pointer items-center justify-between text-xs text-[#334155]">
              <span>چیدمان گزینه‌ها راست‌به‌چپ</span>
              <input
                type="checkbox"
                checked={handwriting.rtlBubbles}
                onChange={(e) => updateH('rtlBubbles', e.target.checked)}
                className="h-4 w-4 rounded border-[#cbd5e1] accent-[#1d4ed8]"
              />
            </label>
          )}
        </div>
      </section>

      <hr className="border-[#e8e4da]" />

      {/* Camera optics & backdrop */}
      <section className="space-y-3.5">
        <h2 className="text-[15px] font-semibold text-[#16202e]">تنظیمات دوربین و نور</h2>

        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#efede7] p-1">
          {BACKDROPS.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => updateC('backdrop', b.id)}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                camera.backdrop === b.id
                  ? 'bg-white text-[#16202e] shadow-xs'
                  : 'text-[#516072] hover:text-[#16202e]'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        <SliderField
          id="cam-lighting"
          label="نور طبیعی پنجره"
          valueLabel={`${toPersianDigits(camera.lighting)}٪`}
          min={0}
          max={100}
          step={2}
          value={camera.lighting}
          onChange={(v) => updateC('lighting', v)}
        />

        <SliderField
          id="cam-shadow"
          label="سایه نرم دست و گوشی"
          valueLabel={`${toPersianDigits(camera.shadowStrength)}٪`}
          min={0}
          max={100}
          step={2}
          value={camera.shadowStrength}
          onChange={(v) => updateC('shadowStrength', v)}
        />

        <SliderField
          id="cam-tilt"
          label="زاویه کادر دوربین"
          valueLabel={`${toPersianDigits(camera.tilt.toFixed(1))}°`}
          min={-5}
          max={5}
          step={0.2}
          value={camera.tilt}
          onChange={(v) => updateC('tilt', v)}
        />

        <SliderField
          id="cam-grain"
          label="نویز طبیعی سنسور"
          valueLabel={`${toPersianDigits(camera.grain)}٪`}
          min={0}
          max={100}
          step={2}
          value={camera.grain}
          onChange={(v) => updateC('grain', v)}
        />

        <SliderField
          id="cam-warmth"
          label="دمای رنگ نور"
          valueLabel={
            camera.warmth === 0
              ? 'خنثی'
              : camera.warmth > 0
                ? `گرم ${toPersianDigits(camera.warmth)}+`
                : `سرد ${toPersianDigits(Math.abs(camera.warmth))}-`
          }
          min={-50}
          max={50}
          step={5}
          value={camera.warmth}
          onChange={(v) => updateC('warmth', v)}
        />
      </section>

      {!isMcq && (
        <>
          <hr className="border-[#e8e4da]" />
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#16202e]">سربرگ مشخصات برگه</h2>
              <input
                type="checkbox"
                aria-label="نمایش سربرگ مشخصات برگه"
                checked={header.showHeader}
                onChange={(e) => onHeaderChange({ ...header, showHeader: e.target.checked })}
                className="h-4 w-4 rounded border-[#cbd5e1] accent-[#1d4ed8]"
              />
            </div>
            {header.showHeader && (
              <div className="grid grid-cols-1 gap-2">
                <input
                  type="text"
                  value={header.studentName}
                  onChange={(e) => onHeaderChange({ ...header, studentName: e.target.value })}
                  placeholder="نام و نام خانوادگی"
                  aria-label="نام و نام خانوادگی"
                  className="w-full rounded-lg border border-[#ddd9ce] bg-white px-3 py-1.5 text-xs focus:border-[#1d4ed8] focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={header.subjectTitle}
                    onChange={(e) => onHeaderChange({ ...header, subjectTitle: e.target.value })}
                    placeholder="نام درس"
                    aria-label="نام درس"
                    className="w-full rounded-lg border border-[#ddd9ce] bg-white px-3 py-1.5 text-xs focus:border-[#1d4ed8] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={header.examDate}
                    onChange={(e) => onHeaderChange({ ...header, examDate: e.target.value })}
                    placeholder="تاریخ"
                    aria-label="تاریخ"
                    className="w-full rounded-lg border border-[#ddd9ce] bg-white px-3 py-1.5 text-xs focus:border-[#1d4ed8] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function buildLossPolyline(lossHistory: number[]): string {
  if (lossHistory.length < 2) return '';
  const minL = Math.min(...lossHistory);
  const maxL = Math.max(...lossHistory);
  const span = Math.max(0.0001, maxL - minL);
  const w = 208;
  const h = 30;
  return lossHistory
    .map((v, i) => {
      const x = 6 + (i / (lossHistory.length - 1)) * w;
      const y = 6 + (1 - (v - minL) / span) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function SliderField({
  id,
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: {
  id: string;
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <label htmlFor={id} className="text-[#334155]">
          {label}
        </label>
        <span className="tabular-nums font-medium text-[#16202e]">{valueLabel}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="studio-range w-full"
      />
    </div>
  );
}
