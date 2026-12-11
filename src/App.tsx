import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ThreeViewport, ThreeViewportRef, AttachmentPlacementConfig } from './components/ThreeViewport';
import { EstimatorSidebar } from './components/EstimatorSidebar';
import { FormalQuoteCard } from './components/FormalQuoteCard';
import { ClientRecallModal } from './components/ClientRecallModal';
import { RacewayDrawOverlay } from './components/RacewayDrawOverlay';
import {
  EstimatorParams,
  EstimatorRates,
  ColorPlane,
  QuoteData,
  QuoteLineItem,
  Customer,
  SupportBarRect,
  OuterEdgeProfile,
  SelectedAttachmentState,
} from './types';
import { DEFAULT_ESTIMATOR_RATES, SEED_CUSTOMERS } from './constants/estimatorDefaults';
import { calculateEstimate, generateSignDescription } from './utils/estimatorMath';
import {
  extractPaletteFromImage,
  extractPlanesFromSvg,
  upscaleAndAutoCropImage,
  generatePrintedDecPatternDataUrl,
  isStandardOneWordColorName,
} from './utils/svgPalette';

export default function App() {
  // Navigation / View layout mode: 'split' | 'modeler' | 'quote'
  const [viewMode, setViewMode] = useState<'split' | 'modeler' | 'quote'>('quote');

  // Sign & Dimensions state
  const [signName, setSignName] = useState('MAIN ENTRANCE SIGN');
  const [dimensions, setDimensions] = useState({ h: 18, w: 30, d: 2.0 });
  const [aspectLocked, setAspectLocked] = useState(true);

  // Layers & Color Planes state
  const [colorPlanes, setColorPlanes] = useState<ColorPlane[]>([
    { name: 'WHITE', hex: '#ffffff', originalHex: '#ffffff', depth: 0.0, render: true, keyVisible: true, outerPerim: false, profile: 'flat' },
    { name: 'BLUE', hex: '#002060', originalHex: '#002060', depth: 0.0, render: true, keyVisible: true, outerPerim: false, profile: 'flat' },
    { name: 'GOLD', hex: '#d4af37', originalHex: '#d4af37', depth: 0.0, render: true, keyVisible: true, outerPerim: false, profile: 'flat' },
  ]);

  const [outerEdgeProfile, setOuterEdgeProfile] = useState<OuterEdgeProfile>('none');
  const [outerEdgeSize, setOuterEdgeSize] = useState(0.25);

  const [returnColor, setReturnColor] = useState('#000000');
  const [returnMode, setReturnMode] = useState<'match' | 'custom'>('match');
  const [returnName, setReturnName] = useState('RETURN/SIDES');
  const [stepWallColor, setStepWallColor] = useState<'neighbor' | 'surface'>('neighbor');

  // Surface texture & tooling
  const [textureType, setTextureType] = useState<'none' | 'wood' | 'pebble'>('none');
  const [invertRelief, setInvertRelief] = useState(false);
  const [meshQuality, setMeshQuality] = useState(512);
  const [brightness, setBrightness] = useState(1.0);
  const [includeTexturesInSave, setIncludeTexturesInSave] = useState(false);

  // Front Overlay
  const [useBaseAsOverlay, setUseBaseAsOverlay] = useState(false);
  const [includeOverlayInRender, setIncludeOverlayInRender] = useState(false);
  const [overlayRes, setOverlayRes] = useState(2048);
  const [overlayImage, setOverlayImage] = useState<HTMLImageElement | null>(null);

  // Hardware Attachments
  const [supportBars, setSupportBars] = useState<SupportBarRect[]>([]);
  const [isRacewayToolOpen, setIsRacewayToolOpen] = useState(false);
  const [racewayHeight, setRacewayHeight] = useState(2.0);
  const [racewayDepth, setRacewayDepth] = useState(1.0);
  const [racewayColorMode, setRacewayColorMode] = useState<'chroma' | 'custom'>('chroma');
  const [racewayColor, setRacewayColor] = useState('#808080');
  const [retainerDepth, setRetainerDepth] = useState(0);
  const [retainerColor, setRetainerColor] = useState('#ffffff');
  const [retainerDs, setRetainerDs] = useState(false);

  const [attachConfig, setAttachConfig] = useState<AttachmentPlacementConfig>({
    shape: 'round',
    size: 1.0,
    length: 1.0,
    color: '#ff0000',
    snapToBack: false,
    faceDir: 'front',
    glbUnit: 'in',
    glbBackImage: false,
  });
  const [isPlacingAttachment, setIsPlacingAttachment] = useState(false);
  const [selectedAttachment, setSelectedAttachment] = useState<SelectedAttachmentState | null>(null);
  const [loadedGlbName, setLoadedGlbName] = useState<string | null>(null);
  const [hasBaseArtwork, setHasBaseArtwork] = useState(false);
  const [modelResetKey, setModelResetKey] = useState(0);

  // Base Image ref for rebuilding mesh
  const baseImageRef = useRef<HTMLImageElement | null>(null);

  // Estimator Parameters & Rates
  const [estimatorRates, setEstimatorRates] = useState<EstimatorRates>(() => {
    try {
      const saved = localStorage.getItem('EZModel_EstimatorDefaults');
      if (saved) return { ...DEFAULT_ESTIMATOR_RATES, ...JSON.parse(saved) };
    } catch {}
    return { ...DEFAULT_ESTIMATOR_RATES };
  });

  const [estimatorParams, setEstimatorParams] = useState<EstimatorParams>({
    height: 18,
    length: 30,
    thickness: 2.0,
    quantity: 1,
    material: 'HDU',
    sides: 'Single',
    texture: 'Smooth',
    edge: 'Square',
    apply_retail: false,
    acm_backer: false,
    v_groove: false,
    cst_material: false,
    use_discount: false,
    discount_pct: 10,
    mask_percent: 0,
    paint_colors: 2,
    pms_matches: 0,
    white_only: false,
    eyebolts: 0,
    vinyl_sqft: 0,
    extras_desc: '',
    extras_cost: 0,
    extras_mode: 'Integrated',
  });

  // Formal Quote State
  const [customers, setCustomers] = useState<Customer[]>(() => {
    try {
      const saved = localStorage.getItem('ezquote_customer_db');
      if (saved) return JSON.parse(saved);
    } catch {}
    return SEED_CUSTOMERS;
  });

  const [savedQuotes, setSavedQuotes] = useState<QuoteData[]>(() => {
    try {
      const saved = localStorage.getItem('ezquote_saved_quotes');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [quote, setQuote] = useState<QuoteData>({
    version: '1.0',
    estimateNumber: '',
    date: new Date().toLocaleDateString(),
    client: '',
    contact: '',
    project: 'Main Entrance Monument',
    email: '',
    terms: '50% down',
    items: [],
    shipping: {
      enabled: false,
      description: 'Packaging & Freight charges',
      price: 0,
    },
    tax: {
      applied: false,
      rate: 7.0,
    },
    images: [],
  });

  const [showRecallModal, setShowRecallModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const threeViewportRef = useRef<ThreeViewportRef>(null);

  // Toast helper
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  // Sync params with dimensions & planes
  useEffect(() => {
    const keyedPlanes = colorPlanes.filter(p => p.render && p.keyVisible && !p.isPrintedDec);
    const paintCount = keyedPlanes.length;
    const allWhite = paintCount > 0 && keyedPlanes.every(p => p.name.trim().toUpperCase() === 'WHITE');
    const pmsMatchCount = keyedPlanes.filter(
      p => p.name.trim() !== '' && !isStandardOneWordColorName(p.name)
    ).length;
    const isTextureWood = textureType === 'wood';
    const isTexturePebble = textureType === 'pebble';
    const textureStr: 'Smooth' | 'Grain' | 'Pebble' = isTextureWood ? 'Grain' : isTexturePebble ? 'Pebble' : 'Smooth';

    setEstimatorParams(prev => ({
      ...prev,
      height: dimensions.h,
      length: dimensions.w,
      thickness: dimensions.d,
      paint_colors: paintCount,
      pms_matches: pmsMatchCount,
      white_only: allWhite,
      texture: textureStr,
      mask_percent: isTextureWood ? 100 : 0,
    }));
  }, [dimensions, colorPlanes, textureType]);

  // Cedar & Pebble validation rule
  useEffect(() => {
    if (estimatorParams.material === 'Cedar' && textureType === 'pebble') {
      setTextureType('wood');
      showToast('⚠️ Western Red Cedar does not support Pebble texture. Switched to Woodgrain.');
    }
  }, [estimatorParams.material, textureType, showToast]);

  // Compute max front plane Z for overlay placement
  const computeMaxPlaneZ = useCallback(
    (planes: ColorPlane[], baseDepth: number, inverted: boolean) => {
      const rendered = planes.filter(p => p.render && !p.isPrintedDec);
      if (rendered.length === 0) return baseDepth;
      if (!inverted) {
        return Math.max(baseDepth, ...rendered.map(p => baseDepth + p.depth));
      }
      const minOff = Math.min(...rendered.map(p => p.depth));
      const maxThickness = baseDepth + Math.max(...rendered.map(p => p.depth)) - minOff;
      return Math.max(
        baseDepth,
        ...rendered.map(p => {
          const invertedO = minOff - p.depth;
          return Math.max(0, maxThickness + invertedO);
        })
      );
    },
    []
  );

  // Live sync overlay texture whenever overlay settings or dimensions change
  useEffect(() => {
    const vp = threeViewportRef.current;
    if (!vp || !vp.hasMesh()) return;
    if (!includeOverlayInRender) {
      vp.updateOverlayTexture(null, dimensions.w, dimensions.h, dimensions.d, dimensions.d, overlayRes);
      return;
    }
    const ovImg = useBaseAsOverlay ? baseImageRef.current : overlayImage;
    const maxZ = computeMaxPlaneZ(colorPlanes, dimensions.d, invertRelief);
    vp.updateOverlayTexture(ovImg || null, dimensions.w, dimensions.h, dimensions.d, maxZ, overlayRes);
  }, [includeOverlayInRender, useBaseAsOverlay, overlayImage, overlayRes, dimensions, colorPlanes, invertRelief, computeMaxPlaneZ]);

  // Sync placement config updates in real time while placing
  useEffect(() => {
    if (isPlacingAttachment) {
      threeViewportRef.current?.updatePlacementConfig(attachConfig);
    }
  }, [attachConfig, isPlacingAttachment]);

  // Compute fabrication estimate
  const estimateResult = calculateEstimate(estimatorParams, estimatorRates);

  // Save rates and customers to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('EZModel_EstimatorDefaults', JSON.stringify(estimatorRates));
    } catch {}
  }, [estimatorRates]);

  useEffect(() => {
    try {
      localStorage.setItem('ezquote_customer_db', JSON.stringify(customers));
    } catch {}
  }, [customers]);

  useEffect(() => {
    try {
      localStorage.setItem('ezquote_saved_quotes', JSON.stringify(savedQuotes));
    } catch {}
  }, [savedQuotes]);

  // Build 3D mesh
  const handleExtrude = useCallback(
    (planesOverride?: ColorPlane[] | unknown, imgOverride?: HTMLImageElement) => {
      const vp = threeViewportRef.current;
      if (!vp) return;

      const activePlanes = Array.isArray(planesOverride) ? planesOverride : colorPlanes;
      const activeImg = imgOverride || baseImageRef.current;

      // CRITICAL: Pass -1 when no O.P. checkbox is checked (never default to 0)
      const outerIdx = activePlanes.findIndex(p => p.outerPerim);

      const triggerOverlay = (baseImgForOverlay: HTMLImageElement) => {
        if (includeOverlayInRender) {
          const ovImg = useBaseAsOverlay ? baseImgForOverlay : overlayImage;
          const maxZ = computeMaxPlaneZ(activePlanes, dimensions.d, invertRelief);
          vp.updateOverlayTexture(ovImg || null, dimensions.w, dimensions.h, dimensions.d, maxZ, overlayRes);
        } else {
          vp.updateOverlayTexture(null, dimensions.w, dimensions.h, dimensions.d, dimensions.d, overlayRes);
        }
      };

      if (!activeImg) {
        const demoCanvas = document.createElement('canvas');
        demoCanvas.width = 800;
        demoCanvas.height = 480;
        const ctx = demoCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, 800, 480);
          ctx.fillStyle = '#002060';
          ctx.font = 'bold 72px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(signName.toUpperCase(), 400, 200);

          ctx.fillStyle = '#d4af37';
          ctx.font = 'bold 36px "Plus Jakarta Sans", sans-serif';
          ctx.fillText('CUSTOM DIMENSIONAL FABRICATION', 400, 300);

          ctx.lineWidth = 12;
          ctx.strokeStyle = '#002060';
          ctx.strokeRect(30, 30, 740, 420);

          const img = new Image();
          img.onload = () => {
            baseImageRef.current = img;
            setHasBaseArtwork(true);
            vp.buildMeshFromImage(
              img,
              dimensions.w,
              dimensions.h,
              dimensions.d,
              activePlanes,
              returnColor,
              returnMode,
              stepWallColor,
              textureType,
              invertRelief,
              meshQuality,
              supportBars,
              racewayDepth,
              racewayHeight,
              racewayColorMode,
              racewayColor,
              outerIdx,
              outerEdgeProfile,
              outerEdgeSize
            );
            triggerOverlay(img);
          };
          img.src = demoCanvas.toDataURL();
        }
        return;
      }

      vp.buildMeshFromImage(
        activeImg,
        dimensions.w,
        dimensions.h,
        dimensions.d,
        activePlanes,
        returnColor,
        returnMode,
        stepWallColor,
        textureType,
        invertRelief,
        meshQuality,
        supportBars,
        racewayDepth,
        racewayHeight,
        racewayColorMode,
        racewayColor,
        outerIdx,
        outerEdgeProfile,
        outerEdgeSize
      );
      triggerOverlay(activeImg);
    },
    [
      signName,
      dimensions,
      colorPlanes,
      returnColor,
      returnMode,
      stepWallColor,
      textureType,
      invertRelief,
      meshQuality,
      supportBars,
      racewayDepth,
      racewayHeight,
      racewayColorMode,
      racewayColor,
      outerEdgeProfile,
      outerEdgeSize,
      includeOverlayInRender,
      useBaseAsOverlay,
      overlayImage,
      overlayRes,
      computeMaxPlaneZ,
    ]
  );

  // Process new artwork (upscale/auto-crop + initial dimension calculation + palette extraction)
  const processArtworkImage = useCallback(
    async (rawImg: HTMLImageElement, isSvg: boolean, preExtractedPlanes: ColorPlane[] | null, sourceDesc: string, suggestedName?: string) => {
      const processedImg = await upscaleAndAutoCropImage(rawImg, isSvg);
      baseImageRef.current = processedImg;
      setHasBaseArtwork(true);

      let wIn = parseFloat((processedImg.width / 25.4).toFixed(2));
      let hIn = parseFloat((processedImg.height / 25.4).toFixed(2));
      if (wIn > 120) {
        const scale = 80 / wIn;
        wIn = 80;
        hIn = parseFloat((hIn * scale).toFixed(2));
      }
      setDimensions(prev => ({
        ...prev,
        w: Math.max(0.5, wIn),
        h: Math.max(0.5, hIn),
      }));

      if (suggestedName) {
        setSignName(suggestedName);
      }

      const finalPlanes =
        preExtractedPlanes && preExtractedPlanes.length > 0 ? preExtractedPlanes : extractPaletteFromImage(processedImg);
      if (finalPlanes.length > 0) {
        setColorPlanes(finalPlanes);
      }
      showToast(`📋 ${sourceDesc}! Analyzed ${finalPlanes.length} colors. Click "Extrude / Render 3D Model" when ready.`);
    },
    [showToast]
  );

  // Global Clipboard (Ctrl+V) listener for pasting artwork
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.indexOf('image') !== -1) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            const reader = new FileReader();
            reader.onload = ev => {
              const dataUrl = ev.target?.result as string;
              const img = new Image();
              img.onload = () => {
                const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                processArtworkImage(img, false, null, 'Pasted artwork from clipboard', `CLIPBOARD SIGN ${timeStr}`);
              };
              img.src = dataUrl;
            };
            reader.readAsDataURL(blob);
            return;
          }
        }
      }

      const text = e.clipboardData?.getData('text/plain') || '';
      if (text.includes('<svg') && text.includes('</svg>')) {
        const activeTag = (document.activeElement?.tagName || '').toLowerCase();
        if (activeTag !== 'textarea' && activeTag !== 'input') {
          e.preventDefault();
          const svgPlanes = extractPlanesFromSvg(text);
          const img = new Image();
          img.onload = () => {
            const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            processArtworkImage(img, true, svgPlanes, 'Pasted SVG code', `SVG SIGN ${timeStr}`);
          };
          img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [processArtworkImage]);

  // Export CNC Settings JSON (Step 7 - compatible with EZModel.html)
  const handleExportJson = useCallback(() => {
    const nameInput = signName.trim() || 'cnc_settings';
    const colorsList = colorPlanes.filter(p => p.render && !p.isPrintedDec).map(p => p.name);
    if (returnColor && returnMode === 'custom') colorsList.push(returnName || 'RETURN/SIDES');
    const boxedSqft = ((dimensions.w * dimensions.h) / 144).toFixed(2);

    const data = {
      signName: nameInput,
      dimensions: {
        h: dimensions.h,
        w: dimensions.w,
        d: dimensions.d,
      },
      axis: 'Z',
      texture: textureType,
      includeTexturesInSave,
      invert: invertRelief,
      outerPerimeterEdge: {
        profile: outerEdgeProfile,
        size: outerEdgeSize,
      },
      supportBars:
        supportBars.length > 0
          ? supportBars.map(r => ({
              ...r,
              depth: racewayDepth,
              height: racewayHeight,
              colorMode: racewayColorMode,
              colorHex: racewayColor,
            }))
          : null,
      retainer: {
        depth: retainerDepth,
        color: retainerColor,
        doubleSided: retainerDs,
      },
      returnColor: {
        mode: returnMode,
        hex: returnColor,
        name: returnName || 'RETURN/SIDES',
      },
      stepWallColor,
      colors: colorsList,
      boxedSqft,
      planes: colorPlanes.map(p => ({
        colorName: p.name,
        depth: p.depth,
        render: p.render,
        key: p.keyVisible,
        outerPerim: p.outerPerim,
        overrideHex: p.hex,
        originalHex: p.originalHex || p.hex,
        edgeProfile: p.profile || 'flat',
        isPrintedDec: !!p.isPrintedDec,
      })),
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nameInput.toLowerCase().endsWith('.json') ? nameInput : `${nameInput.replace(/\s+/g, '_')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`💾 Saved CNC settings JSON for "${nameInput}"`);
  }, [
    signName,
    colorPlanes,
    returnColor,
    returnMode,
    returnName,
    stepWallColor,
    dimensions,
    textureType,
    includeTexturesInSave,
    invertRelief,
    outerEdgeProfile,
    outerEdgeSize,
    retainerDepth,
    retainerColor,
    retainerDs,
    racewayHeight,
    racewayDepth,
    racewayColorMode,
    racewayColor,
    supportBars,
    showToast,
  ]);

  // Open Prior Model (.gltf / .glb / .json)
  const handleOpenPriorModelFile = useCallback(
    async (file: File) => {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (ext === 'json') {
        try {
          const text = await file.text();
          const data = JSON.parse(text);
          const hasEZModelFormat = data && data.dimensions && Array.isArray(data.planes);
          const hasLegacyFormat = data && data.dimX !== undefined && Array.isArray(data.planes);
          if (!hasEZModelFormat && !hasLegacyFormat) {
            window.alert('This file was not created by this app.');
            return;
          }

          const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
          setSignName(data.signName || baseName);

          if (data.dimensions) {
            setDimensions({
              w: parseFloat(data.dimensions.w) || 30,
              h: parseFloat(data.dimensions.h) || 18,
              d: parseFloat(data.dimensions.d) || 2.0,
            });
          } else {
            setDimensions({
              w: parseFloat(data.dimX) || 30,
              h: parseFloat(data.dimY) || 18,
              d: parseFloat(data.dimZ) || 2.0,
            });
          }

          if (data.texture) setTextureType(data.texture);
          if (data.includeTexturesInSave !== undefined) setIncludeTexturesInSave(!!data.includeTexturesInSave);
          if (data.invert !== undefined) setInvertRelief(!!data.invert);
          else if (data.invertRelief !== undefined) setInvertRelief(!!data.invertRelief);

          if (data.outerPerimeterEdge) {
            if (data.outerPerimeterEdge.profile) setOuterEdgeProfile(data.outerPerimeterEdge.profile);
            if (data.outerPerimeterEdge.size !== undefined) {
              setOuterEdgeSize(parseFloat(data.outerPerimeterEdge.size) || 0.25);
            }
          } else {
            if (data.outerEdgeProfile) setOuterEdgeProfile(data.outerEdgeProfile);
            if (data.outerEdgeSize !== undefined) setOuterEdgeSize(parseFloat(data.outerEdgeSize) || 0.25);
          }

          if (data.returnColor && typeof data.returnColor === 'object') {
            if (data.returnColor.mode) setReturnMode(data.returnColor.mode);
            if (data.returnColor.hex) setReturnColor(data.returnColor.hex);
            if (data.returnColor.name) setReturnName(data.returnColor.name);
          } else {
            if (typeof data.returnColor === 'string') setReturnColor(data.returnColor);
            if (data.returnMode) setReturnMode(data.returnMode);
            if (data.returnName) setReturnName(data.returnName);
          }

          if (data.stepWallColor) setStepWallColor(data.stepWallColor);

          if (data.retainer) {
            if (data.retainer.depth !== undefined) setRetainerDepth(parseFloat(data.retainer.depth) || 0);
            if (data.retainer.color) setRetainerColor(data.retainer.color);
            if (data.retainer.doubleSided !== undefined) setRetainerDs(!!data.retainer.doubleSided);
          } else {
            if (data.retainerDepth !== undefined) setRetainerDepth(parseFloat(data.retainerDepth) || 0);
            if (data.retainerColor) setRetainerColor(data.retainerColor);
            if (data.retainerDs !== undefined) setRetainerDs(!!data.retainerDs);
          }

          if (Array.isArray(data.supportBars)) {
            setSupportBars(
              data.supportBars.map((r: any) => ({
                x: Number(r.x) || 0,
                y: Number(r.y) || 0,
                w: Number(r.w) || 0,
                h: Number(r.h) || 0,
              }))
            );
            const firstBar = data.supportBars[0];
            if (firstBar) {
              if (firstBar.depth !== undefined) setRacewayDepth(parseFloat(firstBar.depth) || 1.0);
              if (firstBar.height !== undefined) setRacewayHeight(parseFloat(firstBar.height) || 2.0);
              if (firstBar.colorMode) setRacewayColorMode(firstBar.colorMode);
              if (firstBar.colorHex) setRacewayColor(firstBar.colorHex);
            }
          } else {
            if (data.racewayHeight !== undefined) setRacewayHeight(parseFloat(data.racewayHeight) || 2.0);
            if (data.racewayDepth !== undefined) setRacewayDepth(parseFloat(data.racewayDepth) || 1.0);
            if (data.racewayColorMode) setRacewayColorMode(data.racewayColorMode);
            if (data.racewayColor) setRacewayColor(data.racewayColor);
          }

          const loadedPlanes: ColorPlane[] = data.planes.map((p: any) => ({
            name: p.colorName || p.name || 'COLOR',
            hex: p.overrideHex || p.hex || '#cccccc',
            originalHex: p.originalHex || p.overrideHex || p.hex || '#cccccc',
            depth: parseFloat(p.depth) || 0,
            render: p.render !== false,
            keyVisible: p.key !== false,
            outerPerim: !!p.outerPerim,
            profile: p.edgeProfile || p.profile || 'flat',
            isPrintedDec: !!p.isPrintedDec,
            patternDataUrl: p.isPrintedDec ? generatePrintedDecPatternDataUrl() : undefined,
          }));
          setColorPlanes(loadedPlanes);
          showToast(`📂 Loaded CNC settings from ${file.name}`);
        } catch (err) {
          console.error(err);
          window.alert('Invalid JSON file or not created by this app.');
        }
        return;
      }

      if (ext === 'gltf' || ext === 'glb') {
        const info = await threeViewportRef.current?.loadGlbOrGltfModel(file);
        if (info) {
          if (info.signName) setSignName(info.signName);
          if (info.dimensions) setDimensions(info.dimensions);
          if (info.planes && info.planes.length > 0) setColorPlanes(info.planes);
          if (info.returnColor) setReturnColor(info.returnColor);
          if (info.returnMode) setReturnMode(info.returnMode);
          if (info.returnName) setReturnName(info.returnName);
          if (info.supportBars) setSupportBars(info.supportBars);
          if (info.racewayDepth !== undefined) setRacewayDepth(info.racewayDepth);
          if (info.racewayHeight !== undefined) setRacewayHeight(info.racewayHeight);
          if (info.racewayColor) {
            setRacewayColor(info.racewayColor);
            setRacewayColorMode(info.racewayColor.toLowerCase() === '#00ff00' ? 'chroma' : 'custom');
          }
          if (info.projectedImage) {
            baseImageRef.current = info.projectedImage;
            setHasBaseArtwork(true);
          }
          showToast(`📂 Loaded 3D model ${file.name}`);
        }
      }
    },
    [showToast]
  );

  // Bridge: Push 3D model directly to Formal Quote (accumulates line items and images)
  const handlePushToQuote = () => {
    const signDesc = generateSignDescription(estimatorParams);

    let snapshotUrl: string | undefined = undefined;
    if (threeViewportRef.current) {
      snapshotUrl = threeViewportRef.current.takeSnapshot(false);
    }

    const lineItemId = `line_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const lineItem: QuoteLineItem = {
      id: lineItemId,
      desc: `${quote.items.length + 1}. ${signDesc}`,
      qty: estimatorParams.quantity,
      price: estimateResult.unitPrice,
      subtotal: estimateResult.totalPrice,
      sourceSignName: signName,
      imagePreview: snapshotUrl,
    };

    setQuote(prev => {
      const currentImages =
        prev.images && prev.images.length > 0 ? [...prev.images] : prev.imagePreview ? [prev.imagePreview] : [];
      const newImages = snapshotUrl ? [...currentImages, snapshotUrl] : currentImages;

      return {
        ...prev,
        project: prev.project || signName,
        items: [...prev.items, lineItem],
        imagePreview: snapshotUrl || prev.imagePreview,
        images: newImages,
        shipping: {
          ...prev.shipping,
          description: `Packaging (${estimateResult.packType} ${estimateResult.shipDims}, ${estimateResult.shipWeight} lbs) & Freight via ${estimateResult.carrierRec}`,
        },
      };
    });

    showToast(`✨ Added "${signName}" ($${estimateResult.totalPrice.toFixed(2)}) with 3D render to Formal Quote!`);
  };

  const handleCaptureSnapshot = (lineItemId?: string) => {
    if (threeViewportRef.current) {
      const snap = threeViewportRef.current.takeSnapshot(false);
      setQuote(prev => {
        let updatedItems = prev.items;
        if (lineItemId) {
          updatedItems = prev.items.map(it => (it.id === lineItemId ? { ...it, imagePreview: snap } : it));
        } else if (prev.items.length > 0) {
          const lastIdx = prev.items.length - 1;
          updatedItems = prev.items.map((it, idx) => (idx === lastIdx ? { ...it, imagePreview: snap } : it));
        }
        const updatedImages = updatedItems.map(it => it.imagePreview).filter(Boolean) as string[];
        if (!updatedImages.includes(snap)) updatedImages.push(snap);

        return {
          ...prev,
          items: updatedItems,
          imagePreview: snap,
          images: updatedImages,
        };
      });
      showToast('📸 3D Canvas Snapshot updated on Quote card!');
    }
  };

  const handleSelectCustomerFromModal = (cust: Customer) => {
    setQuote(prev => ({
      ...prev,
      client: cust.company,
      contact: cust.contacts.length > 0 ? cust.contacts[0] : '',
      email: cust.email || prev.email,
      terms: cust.terms || prev.terms,
    }));
    showToast(`✓ Recalled client: ${cust.company}`);
  };

  const handleResetModeler = useCallback(() => {
    baseImageRef.current = null;
    setHasBaseArtwork(false);
    setSignName('MAIN ENTRANCE SIGN');
    setDimensions({ h: 18, w: 30, d: 2.0 });
    setAspectLocked(true);
    setColorPlanes([
      { name: 'WHITE', hex: '#ffffff', originalHex: '#ffffff', depth: 0.0, render: true, keyVisible: true, outerPerim: false, profile: 'flat' },
      { name: 'BLUE', hex: '#002060', originalHex: '#002060', depth: 0.0, render: true, keyVisible: true, outerPerim: false, profile: 'flat' },
      { name: 'GOLD', hex: '#d4af37', originalHex: '#d4af37', depth: 0.0, render: true, keyVisible: true, outerPerim: false, profile: 'flat' },
    ]);
    setOuterEdgeProfile('none');
    setOuterEdgeSize(0.25);
    setReturnColor('#000000');
    setReturnMode('match');
    setReturnName('RETURN/SIDES');
    setStepWallColor('neighbor');

    setTextureType('none');
    setInvertRelief(false);
    setMeshQuality(512);
    setBrightness(1.0);
    setIncludeTexturesInSave(false);

    setUseBaseAsOverlay(false);
    setIncludeOverlayInRender(false);
    setOverlayRes(2048);
    setOverlayImage(null);

    setSupportBars([]);
    setIsRacewayToolOpen(false);
    setRacewayHeight(2.0);
    setRacewayDepth(1.0);
    setRacewayColorMode('chroma');
    setRacewayColor('#808080');
    setRetainerDepth(0);
    setRetainerColor('#ffffff');
    setRetainerDs(false);

    setAttachConfig({
      shape: 'round',
      size: 1.0,
      length: 1.0,
      color: '#ff0000',
      snapToBack: false,
      faceDir: 'front',
      glbUnit: 'in',
      glbBackImage: false,
    });
    setIsPlacingAttachment(false);
    setSelectedAttachment(null);
    setLoadedGlbName(null);

    setEstimatorParams({
      height: 18,
      length: 30,
      thickness: 2.0,
      quantity: 1,
      material: 'HDU',
      sides: 'Single',
      texture: 'Smooth',
      edge: 'Square',
      apply_retail: false,
      acm_backer: false,
      v_groove: false,
      cst_material: false,
      use_discount: false,
      discount_pct: 10,
      mask_percent: 0,
      paint_colors: 3,
      pms_matches: 0,
      white_only: false,
      eyebolts: 0,
      vinyl_sqft: 0,
      extras_desc: '',
      extras_cost: 0,
      extras_mode: 'Integrated',
    });

    setModelResetKey(k => k + 1);
    threeViewportRef.current?.resetModelScene();
  }, []);

  return (
    <div className="h-screen max-h-screen overflow-hidden flex flex-col bg-slate-100 text-slate-800 font-sans print:h-auto print:max-h-none print:overflow-visible print:bg-white">
      {/* Top Navigation Bar */}
      <header className="h-14 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between gap-4 text-white shrink-0 z-30 print:hidden">
        {/* Brand Zone */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-base tracking-tight text-white">
              EZSign<span className="text-amber-400">.Tools</span>
            </span>
            <span className="text-[11px] bg-blue-950 text-blue-300 font-semibold px-2 py-0.5 rounded border border-blue-800">
              Studio V2.0
            </span>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center bg-slate-800 p-1 rounded-lg border border-slate-700/80 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setViewMode('quote')}
            className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${viewMode === 'quote' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'}`}
            title="Focus on Formal Customer Quote & Invoice"
          >
            <span>📄</span>
            <span className="hidden sm:inline">Formal Quote</span>
            {quote.items.length > 0 && (
              <span className="bg-amber-400 text-slate-900 font-bold px-1.5 py-0.2 rounded-full text-[10px]">
                {quote.items.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('modeler')}
            className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${viewMode === 'modeler' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'}`}
            title="Focus on 3D Modeling & Fabrication Estimator"
          >
            <span>📐</span>
            <span className="hidden sm:inline">3D Modeler & Rates</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${viewMode === 'split' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'}`}
            title="Side-by-side 3D Modeler & Formal Quote"
          >
            <span>🔀</span>
            <span className="hidden sm:inline">Split Studio</span>
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowRecallModal(true)}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 rounded-md text-xs font-semibold transition flex items-center gap-1.5"
            title="Recall saved quotes or select clients from directory"
          >
            <span>📁</span>
            <span className="hidden md:inline">Recall Client / Quote</span>
          </button>

          <button
            type="button"
            onClick={handlePushToQuote}
            className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-900 font-bold rounded-md text-xs transition shadow-sm flex items-center gap-1.5"
            title="Transfer current 3D sign fabrication specs and price to the formal quote"
          >
            <span>✨</span>
            <span className="hidden lg:inline">Push to Quote</span>
          </button>
        </div>
      </header>

      {/* Optional Client Notification Toast */}
      {toastMessage && (
        <div className="fixed bottom-4 right-4 z-50 bg-slate-900 text-white font-medium text-xs px-4 py-2.5 rounded-lg shadow-2xl border border-slate-700 flex items-center gap-2">
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex overflow-hidden min-h-0 print:block print:h-auto print:overflow-visible">
        {/* LEFT / 3D MODELER & ESTIMATOR PANE */}
        <div
          className={`flex-1 flex flex-col md:flex-row h-full overflow-hidden min-h-0 bg-white print:hidden ${viewMode === 'quote' ? 'hidden' : viewMode === 'modeler' ? 'w-full' : 'w-full lg:w-[56%] border-r border-slate-200'}`}
        >
          {/* Sidebar Controls Panel */}
          <div className="w-full md:w-[460px] md:min-w-[460px] md:max-w-[460px] shrink-0 h-full overflow-y-auto p-3.5 bg-slate-50 border-r border-slate-200 [overscroll-behavior:contain] [scrollbar-gutter:stable]">
            <EstimatorSidebar
              signName={signName}
              setSignName={setSignName}
              dimensions={dimensions}
              setDimensions={setDimensions}
              aspectLocked={aspectLocked}
              setAspectLocked={setAspectLocked}
              colorPlanes={colorPlanes}
              setColorPlanes={setColorPlanes}
              outerEdgeProfile={outerEdgeProfile}
              setOuterEdgeProfile={setOuterEdgeProfile}
              outerEdgeSize={outerEdgeSize}
              setOuterEdgeSize={setOuterEdgeSize}
              returnColor={returnColor}
              setReturnColor={setReturnColor}
              returnMode={returnMode}
              setReturnMode={setReturnMode}
              returnName={returnName}
              setReturnName={setReturnName}
              stepWallColor={stepWallColor}
              setStepWallColor={setStepWallColor}
              textureType={textureType}
              setTextureType={setTextureType}
              invertRelief={invertRelief}
              setInvertRelief={setInvertRelief}
              meshQuality={meshQuality}
              setMeshQuality={setMeshQuality}
              brightness={brightness}
              setBrightness={setBrightness}
              includeTexturesInSave={includeTexturesInSave}
              setIncludeTexturesInSave={setIncludeTexturesInSave}
              useBaseAsOverlay={useBaseAsOverlay}
              setUseBaseAsOverlay={setUseBaseAsOverlay}
              includeOverlayInRender={includeOverlayInRender}
              setIncludeOverlayInRender={setIncludeOverlayInRender}
              overlayRes={overlayRes}
              setOverlayRes={setOverlayRes}
              overlayImage={overlayImage}
              setOverlayImage={setOverlayImage}
              supportBars={supportBars}
              setSupportBars={setSupportBars}
              onOpenRacewayTool={() => {
                if (!baseImageRef.current) {
                  showToast('⚠️ Load base artwork first before drawing a raceway box.');
                  return;
                }
                setIsRacewayToolOpen(true);
              }}
              racewayHeight={racewayHeight}
              setRacewayHeight={setRacewayHeight}
              racewayDepth={racewayDepth}
              setRacewayDepth={setRacewayDepth}
              racewayColorMode={racewayColorMode}
              setRacewayColorMode={setRacewayColorMode}
              racewayColor={racewayColor}
              setRacewayColor={setRacewayColor}
              retainerDepth={retainerDepth}
              setRetainerDepth={setRetainerDepth}
              retainerColor={retainerColor}
              setRetainerColor={setRetainerColor}
              retainerDs={retainerDs}
              setRetainerDs={setRetainerDs}
              attachConfig={attachConfig}
              setAttachConfig={setAttachConfig}
              isPlacingAttachment={isPlacingAttachment}
              selectedAttachment={selectedAttachment}
              loadedGlbName={loadedGlbName}
              onSelectCustomGlb={async file => {
                const name = await threeViewportRef.current?.loadCustomAttachmentGlb(file);
                if (name) {
                  setLoadedGlbName(name);
                  showToast(`📦 Loaded custom attachment GLB: ${name}`);
                } else {
                  showToast('❌ Failed to load GLB/GLTF attachment.');
                }
              }}
              onPlaceAttachmentClick={() => {
                const vp = threeViewportRef.current;
                if (!vp) return;
                if (isPlacingAttachment) {
                  vp.cancelPlaceAttachment();
                  return;
                }
                if (attachConfig.shape === 'glb' && attachConfig.glbBackImage && loadedGlbName) {
                  const ok = vp.snapBackImageModel(attachConfig.size, attachConfig.glbUnit);
                  if (ok) {
                    showToast('📌 Snapped custom GLB to Back of Image.');
                    return;
                  }
                }
                vp.startPlaceAttachment(attachConfig);
              }}
              onClearAttachmentsClick={() => {
                threeViewportRef.current?.clearAttachments();
                showToast('🧹 Cleared all attachments.');
              }}
              onDupAttachment={offsetX => {
                threeViewportRef.current?.dupSelectedAttachment(offsetX);
              }}
              onDelAttachment={() => {
                threeViewportRef.current?.delSelectedAttachment();
              }}
              onRotateAttachment={axis => {
                threeViewportRef.current?.rotateSelectedAttachment(axis);
              }}
              onResetAttachment={() => {
                threeViewportRef.current?.resetSelectedAttachment(attachConfig.faceDir);
              }}
              onMirrorAttachment={(axis, mirrored) => {
                threeViewportRef.current?.setSelectedAttachmentMirror(axis, mirrored);
              }}
              estimatorParams={estimatorParams}
              setEstimatorParams={setEstimatorParams}
              estimatorRates={estimatorRates}
              setEstimatorRates={setEstimatorRates}
              estimateResult={estimateResult}
              onExtrudeClick={handleExtrude}
              onSaveGltfClick={() => {
                threeViewportRef.current?.exportGLTF(
                  signName,
                  includeTexturesInSave,
                  colorPlanes,
                  returnColor,
                  returnName,
                  supportBars,
                  racewayDepth,
                  racewayHeight,
                  racewayColorMode,
                  racewayColor,
                  dimensions.w,
                  dimensions.h,
                  baseImageRef.current,
                  includeOverlayInRender
                );
              }}
              onExportJsonClick={handleExportJson}
              onOpenPriorModelFile={handleOpenPriorModelFile}
              onPushToQuote={handlePushToQuote}
              onBaseImageLoaded={(img, newPlanes, suggestedDims, fileName) => {
                baseImageRef.current = img;
                setHasBaseArtwork(true);
                if (suggestedDims) {
                  setDimensions(prev => ({ ...prev, w: suggestedDims.w, h: suggestedDims.h }));
                }
                if (fileName) {
                  setSignName(fileName.replace(/\.[^/.]+$/, ''));
                }
                if (newPlanes && newPlanes.length > 0) {
                  setColorPlanes(newPlanes);
                }
                showToast(`🖼️ Artwork loaded (${newPlanes?.length || 0} layers). Click "Extrude / Render 3D Model" when ready.`);
              }}
              onOverlayImageLoaded={(img, label) => {
                setOverlayImage(img);
                if (img) {
                  showToast(`🎨 Front overlay loaded${label ? ` (${label})` : ''}.`);
                }
              }}
              modelResetKey={modelResetKey}
            />
          </div>

          {/* 3D Viewport Target */}
          <div className="flex-1 min-w-0 h-full min-h-0 relative overflow-hidden">
            <ThreeViewport
              ref={threeViewportRef}
              signName={signName}
              brightness={brightness}
              colorPlanes={colorPlanes}
              hasBaseArtwork={hasBaseArtwork}
              onSnapshotTaken={snap => {
                setQuote(prev => ({ ...prev, imagePreview: snap }));
              }}
              onPlacementStateChange={setIsPlacingAttachment}
              onSelectedAttachmentChange={setSelectedAttachment}
            />
          </div>
        </div>

        {/* RIGHT / FORMAL QUOTE PANE */}
        <div
          className={`flex-1 h-full overflow-y-auto p-4 md:p-6 bg-slate-100 print:p-0 print:bg-white print:w-full print:h-auto print:overflow-visible print:block ${viewMode === 'modeler' ? 'hidden print:block' : viewMode === 'split' ? 'w-full lg:w-[48%]' : 'w-full'}`}
        >
          <FormalQuoteCard
            quote={quote}
            setQuote={setQuote}
            customers={customers}
            setCustomers={setCustomers}
            onAddFrom3DModel={handlePushToQuote}
            onRefresh3DSnapshot={handleCaptureSnapshot}
            onNewQuoteResetModeler={handleResetModeler}
            currentSignName={signName}
          />
        </div>
      </main>

      {/* Raceway Interactive Box Drawing Modal */}
      <RacewayDrawOverlay
        isOpen={isRacewayToolOpen}
        baseImage={baseImageRef.current}
        dimY={dimensions.h}
        supportBars={supportBars}
        setSupportBars={setSupportBars}
        onHeightDetected={newH => setRacewayHeight(newH)}
        onClose={() => setIsRacewayToolOpen(false)}
      />

      {/* Saved Quotes & Client Directory Modal */}
      <ClientRecallModal
        isOpen={showRecallModal}
        onClose={() => setShowRecallModal(false)}
        savedQuotes={savedQuotes}
        onSelectQuote={loadedQuote => {
          setQuote(loadedQuote);
          showToast(`✓ Opened quote #${loadedQuote.estimateNumber}`);
        }}
        onDeleteQuote={estNum => {
          setSavedQuotes(prev => prev.filter(q => q.estimateNumber !== estNum));
          showToast(`Deleted quote #${estNum}`);
        }}
        customers={customers}
        onSelectCustomer={handleSelectCustomerFromModal}
      />
    </div>
  );
}
