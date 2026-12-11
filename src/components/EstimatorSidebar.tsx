import React, { useState, useRef, useEffect } from 'react';
import {
  EstimatorParams,
  EstimatorRates,
  ColorPlane,
  SupportBarRect,
  EstimateResult,
  OuterEdgeProfile,
  SelectedAttachmentState,
} from '../types';
import { DEFAULT_ESTIMATOR_RATES } from '../constants/estimatorDefaults';
import {
  upscaleAndAutoCropImage,
  rgbToHex,
  getGeneralColorName,
  extractSvgColors,
  extractPaletteFromImage,
  extractPlanesFromSvg,
  matchHexFromColorName,
  generatePrintedDecPatternDataUrl,
} from '../utils/svgPalette';
import { AttachmentPlacementConfig } from './ThreeViewport';

const DepthInput: React.FC<{ value: number; onChange: (val: number) => void }> = ({ value, onChange }) => {
  const [text, setText] = useState(value.toString());

  useEffect(() => {
    const parsed = parseFloat(text);
    if (isNaN(parsed) || Math.abs(parsed - value) > 0.0001) {
      setText(value.toString());
    }
  }, [value]);

  return (
    <input
      type="text"
      inputMode="decimal"
      value={text}
      onChange={e => {
        const val = e.target.value;
        setText(val);
        const parsed = parseFloat(val);
        if (!isNaN(parsed)) {
          onChange(parsed);
        } else if (val === '' || val === '-' || val === '.' || val === '-.') {
          onChange(0);
        }
      }}
      onBlur={() => {
        const parsed = parseFloat(text);
        const finalVal = isNaN(parsed) ? 0 : parsed;
        setText(finalVal.toString());
        onChange(finalVal);
      }}
      title="Depth (+ Extrude, - Cut)"
      className="w-14 shrink-0 border border-slate-300 rounded px-1 py-0.5 text-center font-mono text-[11px] bg-white focus:ring-1 focus:ring-blue-500 outline-none"
    />
  );
};

interface Props {
  signName: string;
  setSignName: (name: string) => void;
  dimensions: { h: number; w: number; d: number };
  setDimensions: React.Dispatch<React.SetStateAction<{ h: number; w: number; d: number }>>;
  aspectLocked: boolean;
  setAspectLocked: (locked: boolean) => void;
  colorPlanes: ColorPlane[];
  setColorPlanes: React.Dispatch<React.SetStateAction<ColorPlane[]>>;
  outerEdgeProfile: OuterEdgeProfile;
  setOuterEdgeProfile: (val: OuterEdgeProfile) => void;
  outerEdgeSize: number;
  setOuterEdgeSize: (val: number) => void;
  returnColor: string;
  setReturnColor: (color: string) => void;
  returnMode: 'match' | 'custom';
  setReturnMode: (mode: 'match' | 'custom') => void;
  returnName: string;
  setReturnName: (name: string) => void;
  stepWallColor: 'neighbor' | 'surface';
  setStepWallColor: (val: 'neighbor' | 'surface') => void;
  textureType: 'none' | 'wood' | 'pebble';
  setTextureType: (val: 'none' | 'wood' | 'pebble') => void;
  invertRelief: boolean;
  setInvertRelief: (val: boolean) => void;
  meshQuality: number;
  setMeshQuality: (val: number) => void;
  brightness: number;
  setBrightness: (val: number) => void;
  includeTexturesInSave: boolean;
  setIncludeTexturesInSave: (val: boolean) => void;
  // Overlay
  useBaseAsOverlay: boolean;
  setUseBaseAsOverlay: (val: boolean) => void;
  includeOverlayInRender: boolean;
  setIncludeOverlayInRender: (val: boolean) => void;
  overlayRes: number;
  setOverlayRes: (val: number) => void;
  overlayImage: HTMLImageElement | null;
  setOverlayImage: (img: HTMLImageElement | null) => void;
  // Hardware
  supportBars: SupportBarRect[];
  setSupportBars: React.Dispatch<React.SetStateAction<SupportBarRect[]>>;
  onOpenRacewayTool: () => void;
  racewayHeight: number;
  setRacewayHeight: (val: number) => void;
  racewayDepth: number;
  setRacewayDepth: (val: number) => void;
  racewayColorMode: 'chroma' | 'custom';
  setRacewayColorMode: (val: 'chroma' | 'custom') => void;
  racewayColor: string;
  setRacewayColor: (val: string) => void;
  retainerDepth: number;
  setRetainerDepth: (val: number) => void;
  retainerColor: string;
  setRetainerColor: (val: string) => void;
  retainerDs: boolean;
  setRetainerDs: (val: boolean) => void;
  attachConfig: AttachmentPlacementConfig;
  setAttachConfig: React.Dispatch<React.SetStateAction<AttachmentPlacementConfig>>;
  isPlacingAttachment: boolean;
  selectedAttachment: SelectedAttachmentState | null;
  loadedGlbName: string | null;
  onSelectCustomGlb: (file: File) => void;
  onPlaceAttachmentClick: () => void;
  onClearAttachmentsClick: () => void;
  onDupAttachment: (offsetX: number) => void;
  onDelAttachment: () => void;
  onRotateAttachment: (axis: 'x' | 'y' | 'z') => void;
  onResetAttachment: () => void;
  onMirrorAttachment: (axis: 'x' | 'y' | 'z', mirrored: boolean) => void;
  // Estimator
  estimatorParams: EstimatorParams;
  setEstimatorParams: React.Dispatch<React.SetStateAction<EstimatorParams>>;
  estimatorRates: EstimatorRates;
  setEstimatorRates: React.Dispatch<React.SetStateAction<EstimatorRates>>;
  estimateResult: EstimateResult;
  // Actions
  onExtrudeClick: () => void;
  onSaveGltfClick: () => void;
  onExportJsonClick: () => void;
  onOpenPriorModelFile: (file: File) => void;
  onPushToQuote: () => void;
  onBaseImageLoaded: (img: HTMLImageElement, planes?: ColorPlane[], suggestedDims?: { w: number; h: number }, fileName?: string) => void;
  onOverlayImageLoaded: (img: HTMLImageElement | null, label?: string) => void;
  modelResetKey?: number;
}

export const EstimatorSidebar: React.FC<Props> = ({
  signName,
  setSignName,
  dimensions,
  setDimensions,
  aspectLocked,
  setAspectLocked,
  colorPlanes,
  setColorPlanes,
  outerEdgeProfile,
  setOuterEdgeProfile,
  outerEdgeSize,
  setOuterEdgeSize,
  returnColor,
  setReturnColor,
  returnMode,
  setReturnMode,
  returnName,
  setReturnName,
  stepWallColor,
  setStepWallColor,
  textureType,
  setTextureType,
  invertRelief,
  setInvertRelief,
  meshQuality,
  setMeshQuality,
  brightness,
  setBrightness,
  includeTexturesInSave,
  setIncludeTexturesInSave,
  useBaseAsOverlay,
  setUseBaseAsOverlay,
  includeOverlayInRender,
  setIncludeOverlayInRender,
  overlayRes,
  setOverlayRes,
  overlayImage,
  setOverlayImage,
  supportBars,
  setSupportBars,
  onOpenRacewayTool,
  racewayHeight,
  setRacewayHeight,
  racewayDepth,
  setRacewayDepth,
  racewayColorMode,
  setRacewayColorMode,
  racewayColor,
  setRacewayColor,
  retainerDepth,
  setRetainerDepth,
  retainerColor,
  setRetainerColor,
  retainerDs,
  setRetainerDs,
  attachConfig,
  setAttachConfig,
  isPlacingAttachment,
  selectedAttachment,
  loadedGlbName,
  onSelectCustomGlb,
  onPlaceAttachmentClick,
  onClearAttachmentsClick,
  onDupAttachment,
  onDelAttachment,
  onRotateAttachment,
  onResetAttachment,
  onMirrorAttachment,
  estimatorParams,
  setEstimatorParams,
  estimatorRates,
  setEstimatorRates,
  estimateResult,
  onExtrudeClick,
  onSaveGltfClick,
  onExportJsonClick,
  onOpenPriorModelFile,
  onPushToQuote,
  onBaseImageLoaded,
  onOverlayImageLoaded,
  modelResetKey = 0,
}) => {
  const [baseFileStatus, setBaseFileStatus] = useState<string | null>(null);
  const [overlayStatus, setOverlayStatus] = useState<string | null>(null);
  const [showMathModal, setShowMathModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [copiedQuote, setCopiedQuote] = useState(false);
  const [baseAspectRatio, setBaseAspectRatio] = useState<number | null>(null);
  const [dupOffsetX, setDupOffsetX] = useState(2.0);

  const baseInputRef = React.useRef<HTMLInputElement>(null);
  const priorModelInputRef = React.useRef<HTMLInputElement>(null);
  const overlayInputRef = React.useRef<HTMLInputElement>(null);
  const glbInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (modelResetKey === 0) return;
    setBaseFileStatus(null);
    setOverlayStatus(null);
    setBaseAspectRatio(null);
    setShowMathModal(false);
    setCopiedQuote(false);
    setDupOffsetX(2.0);
    if (baseInputRef.current) baseInputRef.current.value = '';
    if (priorModelInputRef.current) priorModelInputRef.current.value = '';
    if (overlayInputRef.current) overlayInputRef.current.value = '';
    if (glbInputRef.current) glbInputRef.current.value = '';
  }, [modelResetKey]);

  const printedPatternUrl = React.useMemo(() => generatePrintedDecPatternDataUrl(), []);

  const finalizeLoadedImage = async (
    rawImg: HTMLImageElement,
    isSvg: boolean,
    statusLabel: string,
    svgText?: string,
    fileName?: string
  ) => {
    const croppedImg = await upscaleAndAutoCropImage(rawImg, isSvg);
    const ar = croppedImg.width / Math.max(1, croppedImg.height);
    setBaseAspectRatio(ar);

    let initW = parseFloat((croppedImg.width / 25.4).toFixed(2));
    let initH = parseFloat((croppedImg.height / 25.4).toFixed(2));
    if (initW > 120) {
      initW = 80;
      initH = parseFloat((80 / ar).toFixed(2));
    }

    setDimensions(prev => ({ ...prev, w: initW, h: initH }));
    setBaseFileStatus(statusLabel);

    let extracted = svgText ? extractPlanesFromSvg(svgText) : [];
    if (extracted.length === 0) {
      extracted = extractPaletteFromImage(croppedImg);
    }

    if (extracted.length > 0) {
      setColorPlanes(extracted);
    }
    onBaseImageLoaded(croppedImg, extracted.length > 0 ? extracted : undefined, { w: initW, h: initH }, fileName);
  };

  const handleBaseFile = (file: File) => {
    if (!file) return;
    const nameWithoutExt = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
    setSignName(nameWithoutExt);

    const fileLower = file.name.toLowerCase();
    const isSvg = file.type === 'image/svg+xml' || fileLower.endsWith('.svg');
    const isPdf = file.type === 'application/pdf' || fileLower.endsWith('.pdf');

    if (fileLower.endsWith('.eps') || fileLower.endsWith('.dxf')) {
      alert(`${fileLower.toUpperCase()} vector files are accepted for 0.085-inch endmill clearance analysis. Native visual 3D preview in browser may not be supported without prior conversion.`);
      return;
    }

    if (isPdf) {
      const pdfjs = (window as any).pdfjsLib;
      if (!pdfjs) {
        alert('PDF library is loading. Please try again.');
        return;
      }
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
          const buffer = e.target?.result as ArrayBuffer;
          const pdf = await pdfjs.getDocument({ data: buffer }).promise;
          const page = await pdf.getPage(1);
          const unscaledViewport = page.getViewport({ scale: 1.0 });
          const targetScale = Math.max(2.0, 4000 / Math.max(unscaledViewport.width, unscaledViewport.height));
          const viewport = page.getViewport({ scale: targetScale });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext('2d');
          await page.render({ canvasContext: ctx, viewport }).promise;

          const img = new Image();
          img.onload = () => finalizeLoadedImage(img, false, `PDF BASE: ${file.name}`, undefined, file.name);
          img.src = canvas.toDataURL('image/png');
        } catch (err) {
          console.error(err);
          alert('Error processing PDF file.');
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = e => {
      const result = e.target?.result;
      if (typeof result !== 'string') return;

      if (isSvg) {
        const img = new Image();
        img.onload = () =>
          finalizeLoadedImage(img, true, `VECTOR BASE (4K): ${file.name}`, result, file.name);
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result)}`;
      } else {
        const img = new Image();
        img.onload = () =>
          finalizeLoadedImage(img, false, `UPSCALED BASE: ${file.name}`, undefined, file.name);
        img.src = result;
      }
    };

    if (isSvg) {
      reader.readAsText(file);
    } else {
      reader.readAsDataURL(file);
    }
  };

  const handleOverlayFile = (file: File) => {
    if (!file) return;
    const fileLower = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || fileLower.endsWith('.pdf');
    const isSvg = file.type === 'image/svg+xml' || fileLower.endsWith('.svg');

    if (isPdf) {
      const pdfjs = (window as any).pdfjsLib;
      if (!pdfjs) {
        alert('PDF library is loading. Please try again.');
        return;
      }
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
          const buffer = e.target?.result as ArrayBuffer;
          const pdf = await pdfjs.getDocument({ data: buffer }).promise;
          const page = await pdf.getPage(1);
          const unscaledViewport = page.getViewport({ scale: 1.0 });
          const targetScale = Math.max(2.0, 4000 / Math.max(unscaledViewport.width, unscaledViewport.height));
          const viewport = page.getViewport({ scale: targetScale });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext('2d');
          await page.render({ canvasContext: ctx, viewport }).promise;
          const img = new Image();
          img.onload = () => {
            setOverlayStatus(`PDF OVERLAY: ${file.name}`);
            setUseBaseAsOverlay(false);
            setOverlayImage(img);
            setIncludeOverlayInRender(true);
            onOverlayImageLoaded(img, `PDF OVERLAY: ${file.name}`);
          };
          img.src = canvas.toDataURL('image/png');
        } catch (err) {
          console.error(err);
          alert('Error processing PDF overlay file.');
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = e => {
      const result = e.target?.result as string;
      const img = new Image();
      img.onload = async () => {
        const upImg = await upscaleAndAutoCropImage(img, isSvg);
        const label = `${isSvg ? 'VECTOR OVERLAY' : 'UPSCALED OVERLAY'}: ${file.name}`;
        setOverlayStatus(label);
        setUseBaseAsOverlay(false);
        setOverlayImage(upImg);
        setIncludeOverlayInRender(true);
        onOverlayImageLoaded(upImg, label);
      };
      img.src = isSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result)}` : result;
    };
    if (isSvg) reader.readAsText(file);
    else reader.readAsDataURL(file);
  };

  const handleHeightChange = (h: number) => {
    setDimensions(prev => {
      if (aspectLocked && prev.h > 0) {
        const ar = baseAspectRatio && baseAspectRatio > 0 ? baseAspectRatio : prev.w / prev.h;
        return { ...prev, h, w: parseFloat((h * ar).toFixed(2)) };
      }
      return { ...prev, h };
    });
  };

  const handleWidthChange = (w: number) => {
    setDimensions(prev => {
      if (aspectLocked && prev.w > 0) {
        const ar = baseAspectRatio && baseAspectRatio > 0 ? baseAspectRatio : prev.w / prev.h;
        return { ...prev, w, h: parseFloat((w / ar).toFixed(2)) };
      }
      return { ...prev, w };
    });
  };

  const togglePrintedDecRow = (checked: boolean) => {
    if (checked) {
      setColorPlanes(prev => [
        ...prev,
        {
          name: 'IMAGE INCLUDES PRINTED DECORATION',
          hex: '#ffffff',
          originalHex: '#ffffff',
          depth: 0.0,
          render: true,
          keyVisible: true,
          outerPerim: false,
          profile: 'flat',
          isPrintedDec: true,
        },
      ]);
    } else {
      setColorPlanes(prev => prev.filter(p => !p.isPrintedDec));
    }
  };

  const copyQuoteText = () => {
    const text = `PROJECT / SIGN: ${signName}\nUNIT PRICE: $${estimateResult.unitPrice.toFixed(2)}\nQTY: ${estimatorParams.quantity}\nTOTAL PRICE: $${estimateResult.totalPrice.toFixed(2)}\nPACKAGING & FREIGHT: ${estimateResult.packType} ${estimateResult.shipDims} (${estimateResult.shipWeight} lbs) | Carrier: ${estimateResult.carrierRec}`;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedQuote(true);
      setTimeout(() => setCopiedQuote(false), 2000);
    });
  };

  return (
    <div className="w-full flex flex-col gap-3.5 text-xs text-slate-700">
      {/* 1. Base Extrude Artwork */}
      <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <label className="font-bold text-slate-800 text-xs">1. Base Extrude Artwork</label>
          <span className="text-[11px] text-slate-400">PNG, JPG, SVG, PDF</span>
        </div>

        <div
          onClick={() => baseInputRef.current?.click()}
          onDragOver={e => e.preventDefault()}
          onDrop={e => {
            e.preventDefault();
            if (e.dataTransfer.files[0]) handleBaseFile(e.dataTransfer.files[0]);
          }}
          className="border-2 border-dashed border-slate-300 hover:border-blue-600 bg-slate-50 hover:bg-blue-50/50 transition p-4 rounded-lg text-center cursor-pointer flex flex-col items-center justify-center gap-1"
        >
          <div className="text-xl">🎯</div>
          <div className="font-semibold text-blue-700 text-xs">Hover here to Paste (Ctrl+V) or Click</div>
          <div className="text-[10px] text-slate-500">Auto-crops oversized SVG boards & upscales</div>
          <input
            ref={baseInputRef}
            type="file"
            accept="image/*,.pdf,.svg,.eps,.dxf"
            className="hidden"
            onChange={e => {
              if (e.target.files?.[0]) handleBaseFile(e.target.files[0]);
              e.target.value = '';
            }}
          />
        </div>

        {baseFileStatus && (
          <div className="bg-emerald-600 text-white font-semibold text-[11px] px-2.5 py-1 rounded text-center truncate">
            ✓ {baseFileStatus}
          </div>
        )}

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-semibold text-slate-600">Model / Sign Name:</label>
          <input
            type="text"
            value={signName}
            onChange={e => setSignName(e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs font-bold text-blue-900 bg-white"
            placeholder="Sign Name"
          />
        </div>

        <button
          type="button"
          onClick={() => priorModelInputRef.current?.click()}
          className="w-full bg-slate-600 hover:bg-slate-700 text-white font-semibold py-1.5 rounded transition text-[11px] cursor-pointer"
        >
          📂 Open Prior Model File (.gltf / .json)
        </button>
        <input
          ref={priorModelInputRef}
          type="file"
          accept=".gltf,.glb,.json"
          className="hidden"
          onChange={e => {
            if (e.target.files?.[0]) onOpenPriorModelFile(e.target.files[0]);
            e.target.value = '';
          }}
        />
      </div>

      {/* 2. Front Overlay Graphic (Optional) */}
      <details className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
        <summary className="font-bold text-slate-800 cursor-pointer text-xs select-none hover:text-blue-700">
          2. Front Overlay Graphic (Optional)
        </summary>
        <div className="mt-3 flex flex-col gap-2 bg-blue-50/40 p-3 rounded border border-blue-100">
          <div
            onClick={() => overlayInputRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              if (e.dataTransfer.files[0]) handleOverlayFile(e.dataTransfer.files[0]);
            }}
            className="border-2 border-dashed border-blue-200 hover:border-blue-500 bg-white p-3 rounded text-center cursor-pointer flex flex-col items-center gap-1"
          >
            <div className="text-lg">🖼️</div>
            <div className="text-xs font-semibold text-blue-800">Drop or Select Overlay Graphic</div>
            <input
              ref={overlayInputRef}
              type="file"
              accept="image/*,.pdf,.svg,.eps,.dxf"
              className="hidden"
              onChange={e => {
                if (e.target.files?.[0]) handleOverlayFile(e.target.files[0]);
                e.target.value = '';
              }}
            />
          </div>

          {(overlayStatus || (useBaseAsOverlay && overlayImage)) && (
            <div className="bg-teal-600 text-white font-semibold text-[11px] px-2 py-1 rounded text-center truncate">
              {useBaseAsOverlay ? 'OVERLAY: BASE ART USED' : overlayStatus}
            </div>
          )}

          <label className="flex items-center gap-2 cursor-pointer bg-white p-2 rounded border border-slate-200 text-xs font-bold text-blue-900">
            <input
              type="checkbox"
              checked={useBaseAsOverlay}
              onChange={e => {
                const checked = e.target.checked;
                setUseBaseAsOverlay(checked);
                if (checked) setIncludeOverlayInRender(true);
              }}
              className="rounded text-blue-600"
            />
            <span>Use Step 1 Base Art as Overlay</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer bg-white p-2 rounded border border-slate-200 text-xs font-bold text-slate-800">
            <input
              type="checkbox"
              checked={includeOverlayInRender}
              onChange={e => setIncludeOverlayInRender(e.target.checked)}
              className="rounded text-blue-600"
            />
            <span>Include Overlay in Render</span>
          </label>

          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">Overlay Res:</span>
            <select
              value={overlayRes}
              onChange={e => setOverlayRes(parseInt(e.target.value, 10))}
              className="border border-slate-300 rounded px-2 py-1 bg-white text-xs"
            >
              <option value="4096">Max Native (4096)</option>
              <option value="2048">Ultra (2048)</option>
              <option value="1024">High (1024)</option>
              <option value="512">Med (512)</option>
              <option value="256">Low (256)</option>
            </select>
          </div>
        </div>
      </details>

      {/* 3. Dimensions H / W / D (in) */}
      <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <label className="font-bold text-slate-800 text-xs">3. Dimensions H / W / D (in):</label>
          <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={aspectLocked}
              onChange={e => setAspectLocked(e.target.checked)}
              className="rounded text-blue-600"
            />
            Lock Aspect
          </label>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <span className="text-[10px] text-slate-500 font-medium block">Height (H):</span>
            <input
              type="number"
              step="0.25"
              value={dimensions.h}
              onChange={e => handleHeightChange(parseFloat(e.target.value) || 1)}
              className="w-full border border-slate-300 rounded px-2 py-1 text-center font-bold text-slate-800"
            />
          </div>
          <div>
            <span className="text-[10px] text-slate-500 font-medium block">Width (W):</span>
            <input
              type="number"
              step="0.25"
              value={dimensions.w}
              onChange={e => handleWidthChange(parseFloat(e.target.value) || 1)}
              className="w-full border border-slate-300 rounded px-2 py-1 text-center font-bold text-slate-800"
            />
          </div>
          <div>
            <span className="text-[10px] text-slate-500 font-medium block">Depth (D):</span>
            <input
              type="number"
              step="0.25"
              value={dimensions.d}
              onChange={e => setDimensions(prev => ({ ...prev, d: parseFloat(e.target.value) || 0.5 }))}
              className="w-full border border-slate-300 rounded px-2 py-1 text-center font-bold text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* 4. Depths & Colors */}
      <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <label className="font-bold text-slate-800 text-xs">4. Depths & Colors (+ Extrude / - Cut):</label>
          <span className="text-[10px] text-slate-500 font-medium">
            {colorPlanes.length} Layers · {estimatorParams.paint_colors} Key
            {estimatorParams.pms_matches > 0 ? ` (${estimatorParams.pms_matches} PMS)` : ''}
          </span>
        </div>

        <label className="flex items-center justify-between bg-blue-50/60 p-2 rounded border border-blue-200 cursor-pointer">
          <span className="flex items-center gap-1.5 font-bold text-[11px] text-blue-900">
            <input
              type="checkbox"
              checked={colorPlanes.some(p => p.isPrintedDec)}
              onChange={e => togglePrintedDecRow(e.target.checked)}
              className="rounded text-blue-600"
            />
            IMAGE INCLUDES PRINTED DECORATION
          </span>
          <span className="text-[10px] text-slate-500 italic">Metadata Only</span>
        </label>

        {/* Table Header */}
        <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500 px-1 py-0.5 border-b border-slate-200">
          <span className="w-6 text-center shrink-0" title="Render in 3D Mesh">Rndr</span>
          <span className="w-7 text-center shrink-0" title={`Count in Key & Quote (non-1-word standard names add $${estimatorRates.PMS_ADDER} PMS match)`}>Key</span>
          <span className="w-6 text-center shrink-0" title="Designate as Outer Perimeter boundary to ignore outer background">O.P.</span>
          <span className="w-10 text-center shrink-0" title="Original Swatch & Override Picker">Color</span>
          <span className="flex-1 min-w-0 px-0.5">Name</span>
          <span className="w-14 text-center shrink-0" title="Edge Bevel Profile">Profile</span>
          <span className="w-20 text-center shrink-0 font-bold text-slate-700">Depth</span>
        </div>

        {/* Color Planes List */}
        <div className="flex flex-col gap-1.5 max-h-60 overflow-y-auto pr-0.5">
          {colorPlanes.length === 0 ? (
            <div className="text-center py-4 text-slate-400 italic text-[11px] border border-dashed border-slate-200 rounded">
              Upload base artwork to set planes
            </div>
          ) : (
            colorPlanes.map((plane, idx) => (
              <div key={idx} className="flex items-center gap-1 p-1 bg-slate-50 rounded border border-slate-200 text-xs">
                {/* Rndr */}
                <div className="w-6 shrink-0 flex justify-center items-center">
                  <input
                    type="checkbox"
                    checked={plane.render}
                    onChange={e => {
                      const checked = e.target.checked;
                      setColorPlanes(prev =>
                        prev.map((p, i) =>
                          i === idx
                            ? { ...p, render: checked, keyVisible: checked ? p.keyVisible : false, outerPerim: checked ? p.outerPerim : false }
                            : p
                        )
                      );
                    }}
                    className="w-3.5 h-3.5 rounded text-emerald-600 cursor-pointer"
                    title="Toggle color inclusion in 3D extrusion"
                  />
                </div>

                {/* Key / PMS */}
                <div className="w-7 shrink-0 flex justify-center items-center">
                  <input
                    type="checkbox"
                    checked={plane.keyVisible}
                    onChange={e => {
                      const checked = e.target.checked;
                      setColorPlanes(prev => prev.map((p, i) => (i === idx ? { ...p, keyVisible: checked } : p)));
                    }}
                    disabled={!plane.render}
                    className="w-3.5 h-3.5 rounded text-blue-600 cursor-pointer disabled:opacity-30"
                    title={`Include in Key & Quote Count (unknown/non-standard 1-word names add $${estimatorRates.PMS_ADDER} PMS)`}
                  />
                </div>

                {/* Outer Perimeter O.P. */}
                <div className="w-6 shrink-0 flex justify-center items-center">
                  <input
                    type="checkbox"
                    checked={plane.outerPerim}
                    onChange={e => {
                      const checked = e.target.checked;
                      setColorPlanes(prev =>
                        prev.map((p, i) => ({
                          ...p,
                          outerPerim: i === idx ? checked : false,
                        }))
                      );
                    }}
                    disabled={!plane.render}
                    className="w-3.5 h-3.5 rounded text-amber-600 cursor-pointer disabled:opacity-30"
                    title="Define as Outer Perimeter boundary (ignores outer background)"
                  />
                </div>

                {/* Original Swatch + Override Picker */}
                <div className="w-10 shrink-0 flex items-center gap-0.5 justify-center">
                  {plane.isPrintedDec ? (
                    <div
                      className="w-5 h-5 rounded border border-slate-400 shrink-0"
                      style={{ backgroundImage: `url(${printedPatternUrl})`, backgroundSize: 'cover' }}
                      title="Printed Decoration"
                    />
                  ) : (
                    <>
                      <div
                        className="w-3.5 h-4 rounded-sm border border-slate-400 shrink-0"
                        style={{ backgroundColor: plane.originalHex || plane.hex }}
                        title="Original Image Color"
                      />
                      <input
                        type="color"
                        value={plane.hex}
                        onChange={e => {
                          const hex = e.target.value;
                          setColorPlanes(prev => prev.map((p, i) => (i === idx ? { ...p, hex } : p)));
                        }}
                        className="w-5 h-5 p-0 border border-slate-300 rounded cursor-pointer shrink-0"
                        title="Override Output Color"
                      />
                    </>
                  )}
                </div>

                {/* Label */}
                <input
                  type="text"
                  value={plane.name}
                  onChange={e => {
                    const newName = e.target.value.toUpperCase();
                    const matchedHex = matchHexFromColorName(newName);
                    setColorPlanes(prev =>
                      prev.map((p, i) =>
                        i === idx ? { ...p, name: newName, hex: matchedHex || p.hex } : p
                      )
                    );
                  }}
                  className="flex-1 min-w-0 border border-slate-300 rounded px-1 py-0.5 text-[11px] font-semibold text-slate-800 bg-white"
                  title="Edit Layer Name"
                />

                {/* Edge Profile */}
                {!plane.isPrintedDec ? (
                  <select
                    value={plane.profile || 'flat'}
                    onChange={e => {
                      const profile = e.target.value as 'flat' | 'round' | 'prismatic';
                      setColorPlanes(prev => prev.map((p, i) => (i === idx ? { ...p, profile } : p)));
                    }}
                    className="w-14 shrink-0 border border-slate-300 rounded px-0.5 py-0.5 text-[10px] bg-white"
                    title="Edge Profile (Flat / Round / Prism)"
                  >
                    <option value="flat">Flat</option>
                    <option value="round">Round</option>
                    <option value="prismatic">Prism</option>
                  </select>
                ) : (
                  <span className="w-14 shrink-0 text-center text-[10px] text-slate-400">—</span>
                )}

                {/* Depth Input */}
                <DepthInput
                  value={plane.depth}
                  onChange={newDepth => {
                    setColorPlanes(prev => prev.map((p, i) => (i === idx ? { ...p, depth: newDepth } : p)));
                  }}
                />
              </div>
            ))
          )}
        </div>

        {/* Outer Perimeter Leading Edge Profile Tool */}
        <div className="bg-slate-50 border border-slate-200 rounded-md p-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-blue-900">Outer Perimeter Leading Edge Tool:</span>
            <span className="text-[10px] text-slate-500">(Front Edge CNC)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <select
              value={outerEdgeProfile}
              onChange={e => setOuterEdgeProfile(e.target.value as OuterEdgeProfile)}
              className="flex-1 border border-slate-300 rounded px-2 py-1 bg-white text-[11px] font-medium"
            >
              <option value="none">None / Sharp 90° Edge</option>
              <option value="chamfer">45° Chamfer (90° CNC Bit)</option>
              <option value="roundover">Roundover (Quarter Round)</option>
            </select>
            <div className="flex items-center gap-1 w-20 shrink-0">
              <input
                type="number"
                min="0"
                max="0.5"
                step="0.05"
                value={outerEdgeSize}
                onChange={e => setOuterEdgeSize(Math.max(0, Math.min(0.5, parseFloat(e.target.value) || 0)))}
                className="w-14 border border-slate-300 rounded px-1 py-1 text-center font-mono text-[11px] bg-white"
                title="Depth / Radius (Max 0.5 inches)"
              />
              <span className="text-[11px] font-bold text-slate-600">in</span>
            </div>
          </div>
        </div>

        {/* Outside Return Color */}
        <div className="pt-2 border-t border-slate-200 flex items-center gap-1.5">
          <span className="font-semibold text-slate-700 text-[11px] whitespace-nowrap">Outside Return:</span>
          <select
            value={returnMode}
            onChange={e => setReturnMode(e.target.value as any)}
            className="border border-slate-300 rounded px-1.5 py-1 bg-white text-[11px] flex-1"
          >
            <option value="match">Match Edge Color</option>
            <option value="custom">Custom Solid Color</option>
          </select>
          <input
            type="color"
            value={returnColor}
            onChange={e => setReturnColor(e.target.value)}
            className="w-7 h-6 p-0 border border-slate-300 rounded cursor-pointer shrink-0"
            title="Outside Return Color"
          />
          <input
            type="text"
            value={returnName}
            onChange={e => setReturnName(e.target.value)}
            className="w-24 border border-slate-300 rounded px-1.5 py-1 text-[11px]"
            placeholder="RETURN/SIDES"
          />
        </div>

        {/* Quick Extrude Button right below Depths */}
        <button
          type="button"
          onClick={onExtrudeClick}
          className="mt-1 w-full bg-blue-800 hover:bg-blue-900 text-white font-bold py-2.5 rounded-md shadow transition text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
        >
          <span>🔨</span>
          <span>Extrude Dimensional Sign</span>
        </button>
      </div>

      {/* 5. Tooling & Surface Texture */}
      <details className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
        <summary className="font-bold text-slate-800 cursor-pointer text-xs select-none hover:text-blue-700">
          5. Tooling Logic & Surface Texture
        </summary>
        <div className="mt-3 flex flex-col gap-2.5 bg-blue-50/40 p-3 rounded border border-blue-100">
          <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={invertRelief}
              onChange={e => setInvertRelief(e.target.checked)}
              className="rounded text-blue-600"
            />
            <span>Invert Relief Pattern</span>
          </label>

          <div className="flex items-center justify-between border-t border-blue-100 pt-2">
            <span className="font-semibold text-slate-700">Interior Side Walls:</span>
            <select
              value={stepWallColor}
              onChange={e => setStepWallColor(e.target.value as any)}
              className="border border-slate-300 rounded px-2 py-1 bg-white text-xs"
            >
              <option value="neighbor">Match Background/Lower Color</option>
              <option value="surface">Match Surface Color</option>
            </select>
          </div>

          <div className="flex items-center justify-between border-t border-blue-100 pt-2">
            <span className="font-semibold text-slate-700">Geometry Resolution:</span>
            <select
              value={meshQuality}
              onChange={e => setMeshQuality(parseInt(e.target.value, 10))}
              className="border border-slate-300 rounded px-2 py-1 bg-white text-xs"
            >
              <option value="2048">Ultra (2048 - Slow/Smooth)</option>
              <option value="1024">High (1024)</option>
              <option value="512">Med (512 - Fast/Jagged)</option>
            </select>
          </div>

          <div className="flex items-center justify-between border-t border-blue-100 pt-2">
            <span className="font-semibold text-slate-700">Background Texture:</span>
            <select
              value={textureType}
              onChange={e => {
                const val = e.target.value as any;
                if (estimatorParams.material === 'Cedar' && val === 'pebble') {
                  alert('Western Red Cedar does not support Pebble texture. Please select Woodgrain or Smooth.');
                  return;
                }
                setTextureType(val);
              }}
              className="border border-slate-300 rounded px-2 py-1 bg-white text-xs"
            >
              <option value="none">None (Good Smooth baseline)</option>
              <option value="wood">Sandblasted Woodgrain</option>
              <option value="pebble" disabled={estimatorParams.material === 'Cedar'}>
                Sandblasted Pebble {estimatorParams.material === 'Cedar' ? '(Not allowed on Cedar)' : ''}
              </option>
            </select>
          </div>

          <div className="border-t border-blue-100 pt-2">
            <div className="flex justify-between text-slate-600 mb-1">
              <span className="font-semibold">Lighting & Brightness:</span>
              <span className="font-mono font-bold text-blue-900">{brightness.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.3"
              max="2.5"
              step="0.05"
              value={brightness}
              onChange={e => setBrightness(parseFloat(e.target.value))}
              className="w-full accent-blue-600 cursor-pointer"
            />
          </div>
        </div>
      </details>

      {/* 6. Tools (Raceway, Retainer, Attachments) */}
      <details className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
        <summary className="font-bold text-slate-800 cursor-pointer text-xs select-none hover:text-blue-700">
          6. Tools (Raceway, Retainer, Attachments)
        </summary>
        <div className="mt-3 flex flex-col gap-2.5 bg-blue-50/40 p-3 rounded border border-blue-100">
          {/* Raceway */}
          <div className="flex flex-col gap-1.5 border-b border-blue-100 pb-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">Raceway ({supportBars.length} drawn):</span>
              <button
                type="button"
                onClick={onOpenRacewayTool}
                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded text-[11px] cursor-pointer"
              >
                Draw Box
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-600">Height / Depth:</span>
              <div className="flex gap-1.5 w-36">
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={racewayHeight}
                  onChange={e => {
                    const val = parseFloat(e.target.value) || 0.1;
                    setRacewayHeight(val);
                    if (supportBars.length > 0 && dimensions.h > 0) {
                      const newH = val / dimensions.h;
                      setSupportBars(prev =>
                        prev.map(r => ({
                          ...r,
                          h: r.y + newH > 1.0 ? 1.0 - r.y : newH,
                        }))
                      );
                    }
                  }}
                  className="w-1/2 border border-slate-300 rounded px-1.5 py-0.5 text-center bg-white"
                  title="Raceway Height (in)"
                />
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={racewayDepth}
                  onChange={e => setRacewayDepth(parseFloat(e.target.value) || 0.1)}
                  className="w-1/2 border border-slate-300 rounded px-1.5 py-0.5 text-center bg-white"
                  title="Raceway Depth (in)"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-600">Color:</span>
              <div className="flex items-center gap-1.5 w-36">
                <select
                  value={racewayColorMode}
                  onChange={e => setRacewayColorMode(e.target.value as 'chroma' | 'custom')}
                  className="flex-1 border border-slate-300 rounded px-1.5 py-0.5 bg-white text-[11px]"
                >
                  <option value="chroma">Chroma Green</option>
                  <option value="custom">Custom Color</option>
                </select>
                {racewayColorMode === 'custom' && (
                  <input
                    type="color"
                    value={racewayColor}
                    onChange={e => setRacewayColor(e.target.value)}
                    className="w-7 h-6 p-0 border border-slate-300 rounded cursor-pointer"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Edge Retainer */}
          <div className="flex flex-col gap-1 border-b border-blue-100 pb-2.5">
            <span className="font-bold text-slate-800">Edge Retainer:</span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.05"
                min="0"
                value={retainerDepth}
                onChange={e => setRetainerDepth(parseFloat(e.target.value) || 0)}
                placeholder="Depth (in)"
                className="flex-1 border border-slate-300 rounded px-2 py-1 bg-white"
              />
              <input
                type="color"
                value={retainerColor}
                onChange={e => setRetainerColor(e.target.value)}
                className="w-7 h-6 p-0 border border-slate-300 rounded cursor-pointer"
                title="Retainer Color"
              />
              <label className="flex items-center gap-1 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={retainerDs}
                  onChange={e => setRetainerDs(e.target.checked)}
                  className="rounded text-blue-600"
                />
                D/S
              </label>
            </div>
          </div>

          {/* Surface Attachments & GLB Import */}
          <div className="flex flex-col gap-2">
            <span className="font-bold text-slate-800">Surface Attachments & GLB Import:</span>
            <div className="flex items-end gap-1.5">
              <div className="flex-1 flex flex-col">
                <span className="text-[10px] text-slate-500 mb-0.5">Shape</span>
                <select
                  value={attachConfig.shape}
                  onChange={e => {
                    const shape = e.target.value as 'round' | 'square' | 'glb';
                    setAttachConfig(prev => ({ ...prev, shape }));
                    if (shape === 'glb' && !loadedGlbName) {
                      glbInputRef.current?.click();
                    }
                  }}
                  className="border border-slate-300 rounded px-1.5 py-1 bg-white text-[11px]"
                >
                  <option value="round">Round Pole</option>
                  <option value="square">Square Post</option>
                  <option value="glb">Custom 3D File</option>
                </select>
              </div>
              <div className="w-14 flex flex-col">
                <span className="text-[10px] text-slate-500 mb-0.5">Size</span>
                <input
                  type="number"
                  step="0.5"
                  min="0.1"
                  value={attachConfig.size}
                  onChange={e => setAttachConfig(prev => ({ ...prev, size: parseFloat(e.target.value) || 1 }))}
                  className="w-full border border-slate-300 rounded px-1.5 py-1 bg-white text-center"
                />
              </div>
              {attachConfig.shape !== 'glb' && (
                <>
                  <div className="w-14 flex flex-col">
                    <span className="text-[10px] text-slate-500 mb-0.5">Length</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      value={attachConfig.length}
                      onChange={e => setAttachConfig(prev => ({ ...prev, length: parseFloat(e.target.value) || 1 }))}
                      className="w-full border border-slate-300 rounded px-1.5 py-1 bg-white text-center"
                    />
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-[10px] text-slate-500 mb-0.5">Color</span>
                    <input
                      type="color"
                      value={attachConfig.color}
                      onChange={e => setAttachConfig(prev => ({ ...prev, color: e.target.value }))}
                      className="w-7 h-6 p-0 border border-slate-300 rounded cursor-pointer"
                    />
                  </div>
                </>
              )}
            </div>

            {attachConfig.shape === 'glb' && (
              <>
                <div className="flex items-center gap-2">
                  <input
                    ref={glbInputRef}
                    type="file"
                    accept=".glb"
                    className="hidden"
                    onChange={e => {
                      if (e.target.files?.[0]) onSelectCustomGlb(e.target.files[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => glbInputRef.current?.click()}
                    className="flex-1 text-left text-[11px] font-bold text-blue-700 underline truncate cursor-pointer"
                  >
                    {loadedGlbName || 'Click to Select .GLB File'}
                  </button>
                  <select
                    value={attachConfig.glbUnit}
                    onChange={e => setAttachConfig(prev => ({ ...prev, glbUnit: e.target.value as 'in' | 'mm' }))}
                    className="w-14 border border-slate-300 rounded px-1 py-0.5 bg-white text-[11px]"
                    title="Original GLB Scale Unit"
                  >
                    <option value="in">IN</option>
                    <option value="mm">MM</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 bg-white p-1.5 rounded border border-slate-200 font-bold text-[11px] text-blue-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attachConfig.glbBackImage}
                    onChange={e => setAttachConfig(prev => ({ ...prev, glbBackImage: e.target.checked }))}
                    className="rounded text-blue-600"
                  />
                  <span>Back Image (Mirror & Center Snap)</span>
                </label>
              </>
            )}

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1 font-bold text-[11px] text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={attachConfig.snapToBack}
                  onChange={e => setAttachConfig(prev => ({ ...prev, snapToBack: e.target.checked }))}
                  className="rounded text-blue-600"
                />
                Snap to Back
              </label>
              <select
                value={attachConfig.faceDir}
                onChange={e => setAttachConfig(prev => ({ ...prev, faceDir: e.target.value as 'front' | 'normal' }))}
                className="border border-slate-300 rounded px-2 py-1 bg-white text-[11px]"
              >
                <option value="front">Face Viewer/Front</option>
                <option value="normal">Align to Surface</option>
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onPlaceAttachmentClick}
                className={`flex-1 font-bold py-1.5 rounded text-white transition cursor-pointer ${
                  isPlacingAttachment ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {attachConfig.shape === 'glb' && attachConfig.glbBackImage
                  ? 'Snap Back Image'
                  : isPlacingAttachment
                  ? 'Hover Returns to Place'
                  : 'Place Object'}
              </button>
              <button
                type="button"
                onClick={onClearAttachmentsClick}
                className="px-3 bg-red-600 hover:bg-red-700 text-white font-bold py-1.5 rounded transition cursor-pointer"
              >
                Clear
              </button>
            </div>

            {isPlacingAttachment && (
              <div className="text-[11px] font-bold text-blue-900 text-center">
                Hover near returns to position, Click to place.
              </div>
            )}

            {selectedAttachment && (
              <div className="mt-1 pt-2 border-t border-dashed border-slate-300 flex flex-col gap-1.5">
                <div className="text-[11px] font-bold text-red-700">Edit Selected Object ({selectedAttachment.name}):</div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.5"
                    value={dupOffsetX}
                    onChange={e => setDupOffsetX(parseFloat(e.target.value) || 0)}
                    className="w-16 border border-slate-300 rounded px-1.5 py-1 bg-white text-center"
                    title="Duplicate X Offset (in)"
                  />
                  <button
                    type="button"
                    onClick={() => onDupAttachment(dupOffsetX)}
                    className="flex-1 bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-1 rounded text-[11px] cursor-pointer"
                  >
                    Dup (X)
                  </button>
                  <button
                    type="button"
                    onClick={onDelAttachment}
                    className="px-3 bg-red-600 hover:bg-red-700 text-white font-bold py-1 rounded text-[11px] cursor-pointer"
                  >
                    Del
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  <button
                    type="button"
                    onClick={() => onRotateAttachment('x')}
                    className="bg-slate-600 hover:bg-slate-700 text-white py-1 rounded text-[10px] font-semibold cursor-pointer"
                  >
                    Rot X 90°
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotateAttachment('y')}
                    className="bg-slate-600 hover:bg-slate-700 text-white py-1 rounded text-[10px] font-semibold cursor-pointer"
                  >
                    Rot Y 90°
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotateAttachment('z')}
                    className="bg-slate-600 hover:bg-slate-700 text-white py-1 rounded text-[10px] font-semibold cursor-pointer"
                  >
                    Rot Z 90°
                  </button>
                  <button
                    type="button"
                    onClick={onResetAttachment}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white py-1 rounded text-[10px] font-semibold cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
                <div className="flex items-center justify-center gap-3 bg-white p-1 rounded border border-slate-200 text-[11px]">
                  <span className="font-bold text-slate-600">Mirror:</span>
                  {(['x', 'y', 'z'] as const).map(ax => (
                    <label key={ax} className="flex items-center gap-1 cursor-pointer font-semibold uppercase">
                      <input
                        type="checkbox"
                        checked={
                          ax === 'x'
                            ? selectedAttachment.mirrorX
                            : ax === 'y'
                            ? selectedAttachment.mirrorY
                            : selectedAttachment.mirrorZ
                        }
                        onChange={e => onMirrorAttachment(ax, e.target.checked)}
                      />
                      {ax}
                    </label>
                  ))}
                </div>
                <div className="text-[10px] text-slate-500 text-center">
                  Use Arrow keys to move active object. Click empty space to deselect.
                </div>
              </div>
            )}
          </div>
        </div>
      </details>

      {/* 7. Render & Export */}
      <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex flex-col gap-2">
        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={includeTexturesInSave}
            onChange={e => setIncludeTexturesInSave(e.target.checked)}
            className="rounded text-blue-600"
          />
          Include Texture Effects in Model File
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSaveGltfClick}
            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-md transition text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>💾</span>
            <span>Save File (.gltf)</span>
          </button>
          <button
            type="button"
            onClick={onExportJsonClick}
            className="px-3 bg-slate-600 hover:bg-slate-700 text-white font-bold py-2 rounded-md transition text-xs cursor-pointer"
            title="Export CNC Settings JSON"
          >
            JSON
          </button>
        </div>
      </div>

      {/* 8. Estimator & Material Toggles */}
      <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <label className="font-bold text-slate-800 text-xs">8. Fabrication Rates & Instant Costing</label>
          <div className="flex items-center gap-1.5">
            {(estimatorParams.height * estimatorParams.length) / 144 > 0 &&
              (estimatorParams.height * estimatorParams.length) / 144 < 3 && (
                <span
                  className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-200"
                  title="Sign area is under 3.00 sqft; unit price uses the 3 sq ft minimum."
                >
                  3 sqft min
                </span>
              )}
            <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              ${estimateResult.unitPrice.toFixed(2)}/ea
            </span>
          </div>
        </div>

        {/* Substrate, Sides, Qty */}
        <div className="grid grid-cols-3 gap-2">
          <div>
            <span className="text-[10px] text-slate-500 font-medium block">Substrate:</span>
            <select
              value={estimatorParams.material}
              onChange={e => setEstimatorParams(prev => ({ ...prev, material: e.target.value as any }))}
              className="w-full border border-slate-300 rounded px-1.5 py-1 bg-white font-semibold"
            >
              <option value="HDU">HDU Board</option>
              <option value="Cedar">Western Cedar</option>
            </select>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 font-medium block">Sides:</span>
            <select
              value={estimatorParams.sides}
              onChange={e => setEstimatorParams(prev => ({ ...prev, sides: e.target.value as any }))}
              className="w-full border border-slate-300 rounded px-1.5 py-1 bg-white font-semibold"
            >
              <option value="Single">Single Sided</option>
              <option value="Double">Double Sided</option>
            </select>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 font-medium block">Quantity:</span>
            <input
              type="number"
              min="1"
              value={estimatorParams.quantity}
              onChange={e => setEstimatorParams(prev => ({ ...prev, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) }))}
              className="w-full border border-slate-300 rounded px-1.5 py-1 text-center font-bold"
            />
          </div>
        </div>

        {/* Checkbox adders */}
        <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2 rounded border border-slate-200 text-xs font-semibold text-slate-700">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={estimatorParams.apply_retail}
              onChange={e => setEstimatorParams(prev => ({ ...prev, apply_retail: e.target.checked }))}
              className="rounded text-blue-600"
            />
            Apply Retail Mult ({estimatorRates.RETAIL_FACTOR}x)
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={estimatorParams.acm_backer}
              onChange={e => setEstimatorParams(prev => ({ ...prev, acm_backer: e.target.checked }))}
              className="rounded text-blue-600"
            />
            ACM Backer Board
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={estimatorParams.v_groove}
              onChange={e => setEstimatorParams(prev => ({ ...prev, v_groove: e.target.checked }))}
              className="rounded text-blue-600"
            />
            V-Groove Carved
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={estimatorParams.cst_material}
              onChange={e => setEstimatorParams(prev => ({ ...prev, cst_material: e.target.checked }))}
              className="rounded text-blue-600"
            />
            CST Material
          </label>
        </div>

        {/* Eyebolts and Vinyl */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className="text-[10px] text-slate-500 font-medium block">Mounting Eyebolts:</span>
            <input
              type="number"
              min="0"
              value={estimatorParams.eyebolts}
              onChange={e => setEstimatorParams(prev => ({ ...prev, eyebolts: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
              className="w-full border border-slate-300 rounded px-2 py-1"
            />
          </div>
          <div>
            <span className="text-[10px] text-slate-500 font-medium block">Vinyl Graphics (sqft):</span>
            <input
              type="number"
              step="0.5"
              min="0"
              value={estimatorParams.vinyl_sqft}
              onChange={e => setEstimatorParams(prev => ({ ...prev, vinyl_sqft: Math.max(0, parseFloat(e.target.value) || 0) }))}
              className="w-full border border-slate-300 rounded px-2 py-1"
            />
          </div>
        </div>

        {/* Extras */}
        <div className="flex flex-col gap-1.5 bg-slate-50 p-2 rounded border border-slate-200">
          <span className="font-semibold text-slate-700 text-[11px]">Special Extras / Custom Ops:</span>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={estimatorParams.extras_desc}
              onChange={e => setEstimatorParams(prev => ({ ...prev, extras_desc: e.target.value }))}
              placeholder="Extras description (e.g. Gold Leaf trim)"
              className="flex-1 border border-slate-300 rounded px-2 py-1 text-xs bg-white"
            />
            <input
              type="number"
              value={estimatorParams.extras_cost || ''}
              onChange={e => setEstimatorParams(prev => ({ ...prev, extras_cost: parseFloat(e.target.value) || 0 }))}
              placeholder="$ Cost"
              className="w-16 border border-slate-300 rounded px-1.5 py-1 text-xs text-right bg-white font-mono"
            />
            <select
              value={estimatorParams.extras_mode}
              onChange={e => setEstimatorParams(prev => ({ ...prev, extras_mode: e.target.value as any }))}
              className="w-20 border border-slate-300 rounded px-1 py-1 text-[11px] bg-white"
            >
              <option value="Integrated">In Base</option>
              <option value="Separate">Separate</option>
            </select>
          </div>
        </div>

        {/* Show Math & Settings buttons */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowMathModal(true)}
            className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-1.5 rounded transition text-xs"
          >
            🔍 Show Math
          </button>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="flex-1 bg-slate-600 hover:bg-slate-700 text-white font-bold py-1.5 rounded transition text-xs"
          >
            ⚙️ Settings
          </button>
        </div>
      </div>

      {/* Instant Fabrication Quote & Push to Quote Card */}
      <div className="bg-gradient-to-br from-blue-900 to-indigo-950 text-white p-4 rounded-xl shadow-lg flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-blue-700/60 pb-2">
          <div>
            <div className="text-[10px] text-blue-200 uppercase tracking-wider font-bold">Fabrication Estimate</div>
            <div className="font-bold text-base text-white">{signName || 'Custom Sign'}</div>
          </div>
          <div className="text-right">
            <div className="text-xl font-black text-amber-300 font-mono">
              ${estimateResult.totalPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[10px] text-blue-300">
              {estimatorParams.quantity} unit{estimatorParams.quantity > 1 ? 's' : ''} @ ${estimateResult.unitPrice.toFixed(2)}
            </div>
          </div>
        </div>

        <div className="bg-white/10 p-2 rounded text-[11px] text-blue-100 flex flex-col gap-1">
          <div>
            <span className="font-bold text-white">Shipping Guidance:</span> {estimateResult.packType} {estimateResult.shipDims} ({estimateResult.shipWeight} lbs)
          </div>
          <div>
            <span className="font-bold text-white">Carrier:</span> {estimateResult.carrierRec}
          </div>
        </div>

        {/* PUSH TO QUOTE BUTTON - The Direct Bridge */}
        <button
          type="button"
          onClick={onPushToQuote}
          className="w-full bg-amber-400 hover:bg-amber-300 text-slate-900 font-extrabold py-2.5 px-4 rounded-lg shadow-md transition flex items-center justify-center gap-2 cursor-pointer text-xs"
        >
          <span>✨</span>
          <span>Add This 3D Sign to Formal Quote</span>
        </button>

        <button
          type="button"
          onClick={copyQuoteText}
          className="w-full bg-blue-800/80 hover:bg-blue-800 text-blue-100 font-semibold py-1.5 rounded text-[11px] transition"
        >
          {copiedQuote ? '✓ Copied to Clipboard!' : '📋 Copy Quote Specs to Clipboard'}
        </button>
      </div>

      {/* Show Math Modal */}
      {showMathModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 bg-blue-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">Detailed Material & Labor Calculation Math</h3>
              <button
                type="button"
                onClick={() => setShowMathModal(false)}
                className="text-white hover:bg-white/20 rounded p-1 text-xs"
              >
                ✕
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2 text-xs text-slate-700">
              {estimateResult.workList.map((line, idx) => {
                if (line.startsWith('###')) {
                  return (
                    <h4 key={idx} className="font-bold text-blue-900 text-xs mt-3 border-b border-blue-100 pb-1">
                      {line.replace('###', '').trim()}
                    </h4>
                  );
                }
                return (
                  <div key={idx} className="font-mono text-[11px] text-slate-600">
                    {line}
                  </div>
                );
              })}
            </div>
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowMathModal(false)}
                className="px-4 py-1.5 bg-slate-800 text-white rounded text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Estimator Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-lg">⚙️</span>
                <div>
                  <h3 className="font-bold text-sm">EZSign Fabrication Rates & Default Settings</h3>
                  <p className="text-[10px] text-slate-300">Changes save automatically to persistent storage</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="text-white hover:bg-white/20 rounded p-1 text-xs"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs text-slate-700">
              {/* 1. Shop Rates & Wholesale Markups */}
              <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 flex flex-col gap-2.5">
                <h4 className="font-bold text-slate-900 text-xs border-b border-slate-200 pb-1">
                  1. Shop Rates & Wholesale Multipliers
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Shop Labor Rate ($/hr):</label>
                    <input
                      type="number"
                      value={estimatorRates.LABOR_RATE_COMBINED}
                      onChange={e => setEstimatorRates(r => ({ ...r, LABOR_RATE_COMBINED: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Retail Factor Mult:</label>
                    <input
                      type="number"
                      step="0.01"
                      value={estimatorRates.RETAIL_FACTOR}
                      onChange={e => setEstimatorRates(r => ({ ...r, RETAIL_FACTOR: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Substrate Drop Mult:</label>
                    <input
                      type="number"
                      step="0.05"
                      value={estimatorRates.SUBSTRATE_DROP}
                      onChange={e => setEstimatorRates(r => ({ ...r, SUBSTRATE_DROP: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">HDU Wholesale Markup:</label>
                    <input
                      type="number"
                      step="0.1"
                      value={estimatorRates.MARKUP_HDU}
                      onChange={e => setEstimatorRates(r => ({ ...r, MARKUP_HDU: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Cedar Wholesale Markup:</label>
                    <input
                      type="number"
                      step="0.1"
                      value={estimatorRates.MARKUP_CEDAR}
                      onChange={e => setEstimatorRates(r => ({ ...r, MARKUP_CEDAR: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">V-Groove Labor Mult:</label>
                    <input
                      type="number"
                      step="0.1"
                      value={estimatorRates.V_GROOVE_MULT}
                      onChange={e => setEstimatorRates(r => ({ ...r, V_GROOVE_MULT: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Substrate Board Costs */}
              <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 flex flex-col gap-2.5">
                <h4 className="font-bold text-slate-900 text-xs border-b border-slate-200 pb-1">
                  2. Raw Substrate Costs ($ / sqft)
                </h4>
                <div className="flex flex-col gap-2">
                  <span className="font-bold text-blue-900 text-[11px]">HDU Board Thicknesses:</span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {[
                      { key: '0.75', label: '0.75" HDU Board' },
                      { key: '1.0', label: '1.00" HDU Board' },
                      { key: '1.5', label: '1.50" HDU Board' },
                      { key: '2.0', label: '2.00" HDU Board' },
                      { key: '3.0', label: '3.00" HDU Board' },
                      { key: '4.0', label: '4.00" HDU Board' },
                    ].map(item => (
                      <div key={item.key}>
                        <label className="text-[10px] text-slate-600 block">{item.label}:</label>
                        <div className="relative">
                          <span className="absolute left-2 top-1 text-slate-400">$</span>
                          <input
                            type="number"
                            step="0.1"
                            value={estimatorRates.HDU_COSTS[item.key] ?? ''}
                            onChange={e => {
                              const val = parseFloat(e.target.value) || 0;
                              setEstimatorRates(r => ({
                                ...r,
                                HDU_COSTS: { ...r.HDU_COSTS, [item.key]: val },
                              }));
                            }}
                            className="w-full border border-slate-300 rounded pl-5 pr-2 py-1 bg-white font-mono"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <span className="font-bold text-amber-900 text-[11px] mt-1">Western Red Cedar Thicknesses:</span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {[
                      { key: '1.5', label: '1.50" Red Cedar' },
                      { key: '1.75', label: '1.75" Red Cedar' },
                    ].map(item => (
                      <div key={item.key}>
                        <label className="text-[10px] text-slate-600 block">{item.label}:</label>
                        <div className="relative">
                          <span className="absolute left-2 top-1 text-slate-400">$</span>
                          <input
                            type="number"
                            step="0.1"
                            value={estimatorRates.CEDAR_COSTS[item.key] ?? ''}
                            onChange={e => {
                              const val = parseFloat(e.target.value) || 0;
                              setEstimatorRates(r => ({
                                ...r,
                                CEDAR_COSTS: { ...r.CEDAR_COSTS, [item.key]: val },
                              }));
                            }}
                            className="w-full border border-slate-300 rounded pl-5 pr-2 py-1 bg-white font-mono"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3. Production Labor Times */}
              <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 flex flex-col gap-2.5">
                <h4 className="font-bold text-slate-900 text-xs border-b border-slate-200 pb-1">
                  3. Production Labor Allocation Times (minutes / sqft)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Base Prep Mins/sqft:</label>
                    <input
                      type="number"
                      value={estimatorRates.LABOR_PREP_MINS_TIME}
                      onChange={e => setEstimatorRates(r => ({ ...r, LABOR_PREP_MINS_TIME: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Mask Application Mins:</label>
                    <input
                      type="number"
                      value={estimatorRates.LABOR_MASK_MINS_TIME}
                      onChange={e => setEstimatorRates(r => ({ ...r, LABOR_MASK_MINS_TIME: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Pebble Sandblast Mins:</label>
                    <input
                      type="number"
                      value={estimatorRates.LABOR_PEBBLE_MINS_TIME}
                      onChange={e => setEstimatorRates(r => ({ ...r, LABOR_PEBBLE_MINS_TIME: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Grain Sandblast Mins:</label>
                    <input
                      type="number"
                      value={estimatorRates.LABOR_GRAIN_MINS_TIME}
                      onChange={e => setEstimatorRates(r => ({ ...r, LABOR_GRAIN_MINS_TIME: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Paint Mins / Color / sqft:</label>
                    <input
                      type="number"
                      value={estimatorRates.LABOR_PAINT_RATE_TIME}
                      onChange={e => setEstimatorRates(r => ({ ...r, LABOR_PAINT_RATE_TIME: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">D/S Mult (HDU / Cedar):</label>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        step="0.05"
                        value={estimatorRates.DOUBLE_SIDED_MULT_HDU}
                        onChange={e => setEstimatorRates(r => ({ ...r, DOUBLE_SIDED_MULT_HDU: parseFloat(e.target.value) || 0 }))}
                        className="w-1/2 border border-slate-300 rounded px-1.5 py-1 bg-white font-mono text-center"
                        title="HDU D/S Mult"
                      />
                      <input
                        type="number"
                        step="0.05"
                        value={estimatorRates.DOUBLE_SIDED_MULT_CEDAR}
                        onChange={e => setEstimatorRates(r => ({ ...r, DOUBLE_SIDED_MULT_CEDAR: parseFloat(e.target.value) || 0 }))}
                        className="w-1/2 border border-slate-300 rounded px-1.5 py-1 bg-white font-mono text-center"
                        title="Cedar D/S Mult"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. CNC Routing & Material Adders */}
              <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 flex flex-col gap-2.5">
                <h4 className="font-bold text-slate-900 text-xs border-b border-slate-200 pb-1">
                  4. CNC Routing & Material Adders
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">CNC HDU ($/sqft):</label>
                    <input
                      type="number"
                      step="0.25"
                      value={estimatorRates.CNC_HDU_SQFT}
                      onChange={e => setEstimatorRates(r => ({ ...r, CNC_HDU_SQFT: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">CNC Cedar ($/sqft):</label>
                    <input
                      type="number"
                      step="0.25"
                      value={estimatorRates.CNC_CEDAR_SQFT}
                      onChange={e => setEstimatorRates(r => ({ ...r, CNC_CEDAR_SQFT: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Sandmask Roll ($/sqft):</label>
                    <input
                      type="number"
                      step="0.25"
                      value={estimatorRates.SANDMASK_COST}
                      onChange={e => setEstimatorRates(r => ({ ...r, SANDMASK_COST: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">PMS Match Adder ($/match):</label>
                    <input
                      type="number"
                      value={estimatorRates.PMS_ADDER}
                      onChange={e => setEstimatorRates(r => ({ ...r, PMS_ADDER: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono font-bold text-blue-900"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Vinyl Graphics ($/sqft):</label>
                    <input
                      type="number"
                      step="0.5"
                      value={estimatorRates.VINYL_COST}
                      onChange={e => setEstimatorRates(r => ({ ...r, VINYL_COST: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">ACM Backer ($/sqft):</label>
                    <input
                      type="number"
                      step="0.25"
                      value={estimatorRates.ACM_COST}
                      onChange={e => setEstimatorRates(r => ({ ...r, ACM_COST: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]">Mounting Eyebolts ($/ea):</label>
                    <input
                      type="number"
                      value={estimatorRates.EYEBOLT_COST}
                      onChange={e => setEstimatorRates(r => ({ ...r, EYEBOLT_COST: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-0.5 text-[11px]" title="Substrate discount multiplier when CST Material is checked (e.g. 0.90 deduction means customer pays 10% cost)">
                      CST Material Deduction Mult:
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="1"
                      value={estimatorRates.CST_MATERIAL_DEDUCTION ?? 0.9}
                      onChange={e => setEstimatorRates(r => ({ ...r, CST_MATERIAL_DEDUCTION: parseFloat(e.target.value) || 0 }))}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono"
                      placeholder="0.90"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setEstimatorRates({ ...DEFAULT_ESTIMATOR_RATES });
                }}
                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded text-xs font-semibold transition"
              >
                Reset to Factory Defaults
              </button>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="px-5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-bold transition shadow"
              >
                Done / Save Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
