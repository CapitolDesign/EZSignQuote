import React, { useRef, useState, useEffect, useCallback } from 'react';
import { QuoteData, QuoteLineItem, Customer } from '../types';
import { generateQBIIF } from '../utils/estimatorMath';
import {
  START_ESTIMATE_NUM,
  idbGet,
  idbSet,
  getStoredHighestAsync,
  recordIssuedNumber,
  sanitizeFilename,
} from '../utils/folderStorage';
import * as XLSX from 'xlsx';

interface Props {
  quote: QuoteData;
  setQuote: React.Dispatch<React.SetStateAction<QuoteData>>;
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  onAddFrom3DModel: () => void;
  onRefresh3DSnapshot: (lineItemId?: string) => void;
  onNewQuoteResetModeler?: () => void;
  currentSignName: string;
}

export const FormalQuoteCard: React.FC<Props> = ({
  quote,
  setQuote,
  customers,
  setCustomers,
  onAddFrom3DModel,
  onRefresh3DSnapshot,
  onNewQuoteResetModeler,
  currentSignName,
}) => {
  const excelFileRef = useRef<HTMLInputElement>(null);
  const signFileRef = useRef<HTMLInputElement>(null);
  const logoFileRef = useRef<HTMLInputElement>(null);
  const fallbackJsonInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // In-memory file cache when directory is selected via HTML5 webkitdirectory
  const folderFilesMap = useRef<Record<string, File>>({});
  const pendingPrintAfterFolderSelect = useRef(false);

  // Folder Connection and Scanning state
  const [isInIframe, setIsInIframe] = useState(false);
  const dirHandleRef = useRef<any>(null);
  const [dirHandle, setDirHandle] = useState<any>(null);
  const [pendingHandle, setPendingHandle] = useState<any>(null);
  const [folderStatusText, setFolderStatusText] = useState('Not Connected (Click button to select F:\\)');
  const [folderStatusColor, setFolderStatusColor] = useState<'red' | 'green' | 'orange'>('red');
  const folderHighestRef = useRef(START_ESTIMATE_NUM - 1);
  const [, setFolderHighest] = useState(START_ESTIMATE_NUM - 1);
  const didInitStorageRef = useRef(false);
  const loadedQuoteNumRef = useRef<string | null>(null);
  const [loadedQuoteNum, setLoadedQuoteNum] = useState<string | null>(null);
  const [directoryFilesMap, setDirectoryFilesMap] = useState<Record<string, any>>({});
  const [savedQuotesList, setSavedQuotesList] = useState<string[]>([]);
  const [savedQuoteSearch, setSavedQuoteSearch] = useState('');
  const [selectedSavedQuote, setSelectedSavedQuote] = useState('');
  const [excelStatus, setExcelStatus] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [pasteTargetLineId, setPasteTargetLineId] = useState<string | null>(null);

  useEffect(() => {
    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  // ---------- Folder Connection & Scan Logic ----------
  const markFolderConnected = useCallback((handle: any) => {
    dirHandleRef.current = handle;
    setDirHandle(handle);
    setPendingHandle(null);
    setFolderStatusText(`Locked to: F:\\ (${handle.name})`);
    setFolderStatusColor('green');
  }, []);

  // Scans files via FileSystemDirectoryHandle (native top-level)
  const refreshDirectoryFiles = useCallback(async (handleOverride?: any): Promise<number> => {
    const handle = handleOverride || dirHandleRef.current;
    if (!handle) return folderHighestRef.current;

    const filesMap: Record<string, any> = {};
    const fileNames: string[] = [];
    let highestNum = START_ESTIMATE_NUM - 1;

    try {
      for await (const entry of handle.values()) {
        if (entry.kind !== 'file') continue;
        if (entry.name.toLowerCase().endsWith('.json')) {
          filesMap[entry.name] = entry;
          fileNames.push(entry.name);
        }
        // Match ANY file starting with digits (e.g. 11363-Client, 11363.json, 11363.pdf)
        const match = entry.name.match(/^(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > highestNum) highestNum = num;
        }
      }

      folderHighestRef.current = highestNum;
      setFolderHighest(highestNum);
      setDirectoryFilesMap(filesMap);
      setSavedQuotesList(fileNames.sort());
      if (highestNum >= START_ESTIMATE_NUM) {
        await recordIssuedNumber(highestNum);
      }
      return highestNum;
    } catch (err) {
      return highestNum;
    }
  }, []);

  const autoSetNextEstimateNumber = useCallback(async (handleOverride?: any): Promise<string> => {
    const activeHandle = handleOverride || dirHandleRef.current;
    let highest = START_ESTIMATE_NUM - 1;
    if (activeHandle) {
      highest = await refreshDirectoryFiles(activeHandle);
    } else if (folderHighestRef.current >= START_ESTIMATE_NUM) {
      highest = folderHighestRef.current;
    } else {
      const stored = await getStoredHighestAsync();
      highest = Math.max(highest, stored);
    }

    const nextNum = Math.max(START_ESTIMATE_NUM, highest + 1);
    const nextStr = String(nextNum);
    loadedQuoteNumRef.current = nextStr;
    setLoadedQuoteNum(nextStr);
    setQuote(prev => ({ ...prev, estimateNumber: nextStr }));
    return nextStr;
  }, [refreshDirectoryFiles, setQuote]);

  // Handle files selected via HTML5 folder picker (works seamlessly in all environments & iframes)
  const handleFolderInputFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    let folderName = 'Connected Folder';
    let highestNum = START_ESTIMATE_NUM - 1;
    const jsonMap: Record<string, File> = {};
    const jsonNames: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const relPath = file.webkitRelativePath || file.name;
      const parts = relPath.split('/');
      if (parts.length > 1 && folderName === 'Connected Folder') {
        folderName = parts[0];
      }

      const fileName = file.name;
      if (fileName.toLowerCase().endsWith('.json')) {
        jsonMap[fileName] = file;
        jsonNames.push(fileName);
      }

      // Check ANY file starting with digits for highest estimate number
      const match = fileName.match(/^(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > highestNum) highestNum = num;
      }
    }

    folderFilesMap.current = jsonMap;
    folderHighestRef.current = highestNum;
    setFolderHighest(highestNum);
    setSavedQuotesList(jsonNames.sort());
    // Clarify that HTML5 input provides read scan only
    setFolderStatusText(`Scanned folder: ${folderName} (${files.length} files scanned). Click "Select Storage Folder (F:\\)" to enable direct saving.`);
    setFolderStatusColor('orange');

    if (highestNum >= START_ESTIMATE_NUM) {
      await recordIssuedNumber(highestNum);
      const nextNum = highestNum + 1;
      setQuote(prev => ({ ...prev, estimateNumber: String(nextNum) }));
      showToast(`✓ Scanned "${folderName}": Highest Estimate is #${highestNum}. Next estimate set to #${nextNum}.`);
    } else {
      const nextNum = START_ESTIMATE_NUM;
      setQuote(prev => ({ ...prev, estimateNumber: String(nextNum) }));
      showToast(`✓ Scanned "${folderName}": No previous estimates found. Starting at #${nextNum}.`);
    }

    if (pendingPrintAfterFolderSelect.current) {
      pendingPrintAfterFolderSelect.current = false;
      setTimeout(() => {
        printAndSavePDF();
      }, 400);
    }
  };

  // Select Storage Folder: File System Access API
  const selectStorageFolder = async (): Promise<any> => {
    // If inside cross-origin iframe, showDirectoryPicker is prohibited by browser policy
    if (typeof window !== 'undefined' && window.self !== window.top) {
      showToast('⚠️ Embedded preview active: Direct folder saving is restricted in iframes by browser security.');
      const confirmOpen = window.confirm(
        'Direct local folder saving to F:\\ requires running the app in a standalone browser tab due to browser security restrictions in embedded preview frames.\n\nOpen app in a new tab now to authorize your folder?'
      );
      if (confirmOpen) {
        window.open(window.location.href, '_blank');
      }
      return null;
    }

    if ('showDirectoryPicker' in window) {
      try {
        const handle = await (window as any).showDirectoryPicker({
          id: 'ez_tmp_folder',
          mode: 'readwrite',
          startIn: 'documents',
        });
        dirHandleRef.current = handle;
        markFolderConnected(handle);
        await idbSet('dirHandle', handle);
        const nextNum = await autoSetNextEstimateNumber(handle);
        showToast(`✓ Storage folder connected: "${handle.name}". Direct saving enabled. Next estimate is #${nextNum}.`);
        return handle;
      } catch (err: any) {
        if (err.name === 'AbortError') return null;
        console.error('showDirectoryPicker error:', err);
        showToast(`⚠️ Folder access error: ${err.message || 'Permission denied'}`);
      }
    } else {
      showToast('⚠️ Your browser does not support the File System Access API. Please use Chrome or Edge.');
    }
    return null;
  };

  const reconnectFolder = async (): Promise<any> => {
    if (!pendingHandle) return selectStorageFolder();
    if (typeof window !== 'undefined' && window.self !== window.top) {
      showToast('⚠️ Open in Standalone Tab to reconnect local folder access.');
      window.open(window.location.href, '_blank');
      return null;
    }
    try {
      const perm = await pendingHandle.requestPermission({ mode: 'readwrite' });
      if (perm === 'granted') {
        dirHandleRef.current = pendingHandle;
        markFolderConnected(pendingHandle);
        await autoSetNextEstimateNumber(pendingHandle);
        showToast(`✓ Reconnected to ${pendingHandle.name}`);
        return pendingHandle;
      } else {
        showToast(`⚠️ Permission was not granted for "${pendingHandle.name}". Click Select Storage Folder to re-choose.`);
      }
    } catch (err: any) {
      console.warn('reconnectFolder failed:', err);
      showToast(`⚠️ Could not re-authorize folder: ${err?.message || 'Access error'}`);
    }
    return null;
  };

  // Init storage folder & load saved company logo on first mount
  useEffect(() => {
    if (didInitStorageRef.current) return;
    didInitStorageRef.current = true;

    try {
      const savedLogo = localStorage.getItem('ezquote_saved_company_logo');
      if (savedLogo) {
        setQuote(prev => (prev.logoPreview ? prev : { ...prev, logoPreview: savedLogo }));
      }
    } catch {}

    const initStorage = async () => {
      // Set initial estimate number right away based on stored highest or default
      const stored = await getStoredHighestAsync();
      const initialNum = Math.max(START_ESTIMATE_NUM, stored + 1);
      setQuote(prev => ({ ...prev, estimateNumber: prev.estimateNumber || String(initialNum) }));

      const saved = await idbGet('dirHandle');
      if (!saved) return;

      try {
        const perm = await saved.queryPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
          dirHandleRef.current = saved;
          markFolderConnected(saved);
          await autoSetNextEstimateNumber(saved);
        } else {
          setPendingHandle(saved);
          setFolderStatusText(`Folder "${saved.name}" remembered - click Reconnect to scan`);
          setFolderStatusColor('orange');
        }
      } catch {
      }
    };

    initStorage();
  }, [markFolderConnected, autoSetNextEstimateNumber, setQuote]);

  // Ensure unique estimate number before save / print / export
  const ensureUniqueEstimateNumber = async (handleOverride?: any): Promise<string> => {
    const raw = (quote.estimateNumber || '').trim();
    const active = handleOverride || dirHandleRef.current || dirHandle;

    // Quote already issued this number (loaded from file, or saved earlier this session)
    if (raw !== '' && (raw === loadedQuoteNumRef.current || raw === loadedQuoteNum)) {
      return raw;
    }

    let currentHigh = folderHighestRef.current;
    if (active) {
      currentHigh = await refreshDirectoryFiles(active);
    }

    const storedHigh = await getStoredHighestAsync();
    const high = Math.max(START_ESTIMATE_NUM - 1, currentHigh, storedHigh);
    const m = raw.match(/^(\d+)/);
    if (!m) return raw || String(START_ESTIMATE_NUM);

    const n = parseInt(m[1], 10);
    let finalNum = String(n);
    if (n <= high && raw !== loadedQuoteNumRef.current && raw !== loadedQuoteNum) {
      const next = high + 1;
      finalNum = String(next);
      setQuote(prev => ({ ...prev, estimateNumber: finalNum }));
      showToast(`⚠️ Estimate #${raw} was already used in this directory. Assigned next available: #${finalNum}.`);
      await recordIssuedNumber(next);
    } else {
      await recordIssuedNumber(n);
    }

    loadedQuoteNumRef.current = finalNum;
    setLoadedQuoteNum(finalNum);
    return finalNum;
  };

  // Save quote strictly to connected storage folder (JSON only - NO fallback downloads)
  const saveQuoteToDirectory = async (
    silent = false,
    handleOverride?: any,
    estNumOverride?: string,
    baseNameOverride?: string
  ): Promise<string> => {
    let activeHandle = handleOverride || dirHandleRef.current || dirHandle;

    if (!activeHandle && pendingHandle) {
      const reconnected = await reconnectFolder();
      if (reconnected) activeHandle = pendingHandle;
    }

    if (!activeHandle) {
      activeHandle = await selectStorageFolder();
    }

    if (!activeHandle) {
      showToast('⚠️ Storage folder is not authorized. Cannot save quote (must select a valid folder).');
      return '';
    }

    const estNum = estNumOverride || (await ensureUniqueEstimateNumber(activeHandle));
    loadedQuoteNumRef.current = estNum;
    setLoadedQuoteNum(estNum);

    const client = quote.client.trim() || 'Unspecified Client';
    const project = quote.project.trim() || 'Project';
    const baseName = baseNameOverride || `${sanitizeFilename(estNum)}-${sanitizeFilename(client)}-${sanitizeFilename(project)}`;
    const fileName = `${baseName}.json`;

    const quoteDataToSave: QuoteData = {
      ...quote,
      estimateNumber: estNum,
    };

    const jsonContent = JSON.stringify(quoteDataToSave, null, 2);

    try {
      const fileHandle = await activeHandle.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(jsonContent);
      await writable.close();

      const savedFile = await fileHandle.getFile();
      if (savedFile.size > 0) {
        if (!silent) showToast(`✓ Quote JSON successfully saved: ${fileName}`);
        await refreshDirectoryFiles(activeHandle);
        return fileName;
      }
      throw new Error('Written file was empty');
    } catch (err: any) {
      console.warn('Direct directory write failed, attempting permission request:', err);
      try {
        const perm = await activeHandle.requestPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
          const fileHandle = await activeHandle.getFileHandle(fileName, { create: true });
          const writable = await fileHandle.createWritable();
          await writable.write(jsonContent);
          await writable.close();
          if (!silent) showToast(`✓ Quote JSON successfully saved: ${fileName}`);
          await refreshDirectoryFiles(activeHandle);
          return fileName;
        }
      } catch (e2) {
        console.error('Permission request failed:', e2);
      }
      showToast(`⚠️ Unable to save quote to folder "${activeHandle.name}": ${err?.message || 'Access error'}`);
      return '';
    }
  };

  // Export QB Desktop IIF strictly to storage folder (NO fallback downloads)
  const exportQBIIF = async (
    silent = false,
    handleOverride?: any,
    estNumOverride?: string,
    baseNameOverride?: string
  ): Promise<void> => {
    let activeHandle = handleOverride || dirHandleRef.current || dirHandle;

    if (!activeHandle && pendingHandle) {
      const reconnected = await reconnectFolder();
      if (reconnected) activeHandle = pendingHandle;
    }

    if (!activeHandle) {
      activeHandle = await selectStorageFolder();
    }

    if (!activeHandle) {
      showToast('⚠️ Storage folder is not authorized. QuickBooks IIF cannot be saved.');
      return;
    }

    const estNum = estNumOverride || (await ensureUniqueEstimateNumber(activeHandle)) || '11300';
    loadedQuoteNumRef.current = estNum;
    setLoadedQuoteNum(estNum);

    const clientName = quote.client.trim() || 'Unspecified Client';
    const project = quote.project.trim() || 'Project';
    const baseName = baseNameOverride || `${sanitizeFilename(estNum)}-${sanitizeFilename(clientName)}-${sanitizeFilename(project)}`;
    const fileName = `${baseName}.iif`;

    const iifText = generateQBIIF({ ...quote, estimateNumber: estNum });

    try {
      const fileHandle = await activeHandle.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(iifText);
      await writable.close();

      const savedFile = await fileHandle.getFile();
      if (savedFile.size > 0) {
        if (!silent) showToast(`✓ QuickBooks Desktop IIF successfully saved: ${fileName}`);
        return;
      }
      throw new Error('IIF file was empty');
    } catch (e: any) {
      console.warn('Direct IIF write failed, attempting permission request:', e);
      try {
        const perm = await activeHandle.requestPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
          const fileHandle = await activeHandle.getFileHandle(fileName, { create: true });
          const writable = await fileHandle.createWritable();
          await writable.write(iifText);
          await writable.close();
          if (!silent) showToast(`✓ QuickBooks Desktop IIF successfully saved: ${fileName}`);
          return;
        }
      } catch (e2) {
        console.error('Permission request failed:', e2);
      }
      showToast(`⚠️ Unable to save IIF to folder "${activeHandle.name}": ${e?.message || 'Access error'}`);
    }
  };

  // PRINT & AUTO-SAVE PDF + JSON + IIF WITH MATCHING FILENAMES (EXACTLY LIKE ATTACHED CODE)
  const printAndSavePDF = async () => {
    let activeDir = dirHandleRef.current || dirHandle;

    if (!activeDir && pendingHandle) {
      const reconnected = await reconnectFolder();
      if (reconnected) activeDir = pendingHandle;
    }

    // Storage folder must be selected so JSON and IIF files can be saved to user's folder
    if (!activeDir) {
      activeDir = await selectStorageFolder();
    }

    if (!activeDir) {
      showToast('⚠️ Storage folder required: please choose your storage folder first so quote JSON & IIF can be saved.');
      return;
    }

    // Determine the single unified estimate number for all 3 files
    const estNum = (await ensureUniqueEstimateNumber(activeDir)) || '11300';
    loadedQuoteNumRef.current = estNum;
    setLoadedQuoteNum(estNum);

    const client = quote.client.trim() || 'Unspecified Client';
    const project = quote.project.trim() || 'Project';

    const cleanEst = sanitizeFilename(estNum);
    const cleanClient = sanitizeFilename(client);
    const cleanProject = sanitizeFilename(project);

    // Identical file base name for all 3 formats
    const fileBaseName = `${cleanEst}-${cleanClient}-${cleanProject}`;

    // Dynamically set page title so browser PDF Save default name matches JSON / IIF file name
    const originalTitle = document.title;
    document.title = fileBaseName;

    // Auto save JSON and IIF files strictly using the exact same estNum and fileBaseName
    const savedName = await saveQuoteToDirectory(false, activeDir, estNum, fileBaseName);
    if (!savedName) {
      showToast(`⚠️ Could not save JSON quote to "${activeDir.name}". Print aborted to prevent unsaved quotes.`);
      return;
    }
    await exportQBIIF(false, activeDir, estNum, fileBaseName);

    showToast(`✓ All files unified: ${fileBaseName} (.pdf, .json, .iif) in "${activeDir.name}". Opening print dialog...`);

    // Ensure React DOM reflects the unified estimate number before invoking browser print
    await new Promise<void>(resolve => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      } else {
        setTimeout(resolve, 30);
      }
    });

    // Execute print reliably: try window.print(), and if in an iframe where window.print() is restricted or blocked, use a clean popup print window with full styling
    try {
      window.print();
    } catch (e) {
      console.warn('Standard window.print call restricted, attempting print window fallback:', e);
    }

    // Also support iframe fallback using a print window if standard window.print does not trigger or is blocked
    const printArea = document.getElementById('printEstimateArea');
    if (printArea && typeof window !== 'undefined' && window.self !== window.top) {
      try {
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
            .map(el => el.outerHTML)
            .join('\n');
          printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>${fileBaseName}</title>
  ${styles}
  <style>
    body { background: #ffffff !important; padding: 20px; font-family: 'Segoe UI', Arial, sans-serif; }
    .print\\:hidden, button, input[type="file"] { display: none !important; }
    input, select, textarea { border: none !important; background: transparent !important; appearance: none !important; }
    #printEstimateArea { width: 100% !important; max-width: 100% !important; box-shadow: none !important; border: none !important; padding: 0 !important; }
  </style>
</head>
<body>
  <div id="printEstimateArea">
    ${printArea.innerHTML}
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
        window.close();
      }, 500);
    };
  <\/script>
</body>
</html>`);
          printWindow.document.close();
        }
      } catch (err) {
        console.warn('Print window creation error:', err);
      }
    }

    // Restore browser title
    setTimeout(() => {
      document.title = originalTitle;
    }, 1500);
  };

  // Start New Quote
  const handleStartNewQuote = async () => {
    loadedQuoteNumRef.current = null;
    setLoadedQuoteNum(null);
    onNewQuoteResetModeler?.();
    const active = dirHandleRef.current || dirHandle;
    const nextNum = await autoSetNextEstimateNumber(active);
    setQuote({
      version: '1.0',
      estimateNumber: nextNum,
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
      logoPreview: quote.logoPreview,
    });
    showToast(`🆕 Started New Quote #${nextNum} & reset 3D Modeler`);
  };

  // Clone Quote
  const handleCloneQuote = async () => {
    loadedQuoteNumRef.current = null;
    setLoadedQuoteNum(null);
    const active = dirHandleRef.current || dirHandle;
    const nextNum = await autoSetNextEstimateNumber(active);
    setQuote(prev => ({
      ...prev,
      estimateNumber: nextNum,
      date: new Date().toLocaleDateString(),
    }));
    showToast(`📋 Cloned quote as Estimate #${nextNum}`);
  };

  // Load selected saved quote from directory
  const loadSelectedQuoteFromDirectory = async (fileName: string) => {
    if (!fileName) return;

    if (dirHandle && directoryFilesMap[fileName]) {
      try {
        const fileHandle = directoryFilesMap[fileName];
        const file = await fileHandle.getFile();
        const text = await file.text();
        parseAndApplyQuoteJSON(text);
        showToast(`✓ Opened saved quote: ${fileName}`);
        return;
      } catch (err) {
        // Fallback below
      }
    }

    if (folderFilesMap.current[fileName]) {
      try {
        const file = folderFilesMap.current[fileName];
        const text = await file.text();
        parseAndApplyQuoteJSON(text);
        showToast(`✓ Opened saved quote: ${fileName}`);
        return;
      } catch (err) {
        // Fallback below
      }
    }

    fallbackJsonInputRef.current?.click();
  };

  const handleFallbackFileLoad = (file: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      const text = e.target?.result as string;
      parseAndApplyQuoteJSON(text);
      showToast(`✓ Opened quote: ${file.name}`);
    };
    reader.readAsText(file);
  };

  const parseAndApplyQuoteJSON = (jsonString: string) => {
    try {
      const data = JSON.parse(jsonString);

      if (data.estimateNumber) {
        const estStr = String(data.estimateNumber).trim();
        loadedQuoteNumRef.current = estStr;
        setLoadedQuoteNum(estStr);
        recordIssuedNumber(data.estimateNumber);
      }

      setQuote(prev => ({
        ...prev,
        estimateNumber: data.estimateNumber || prev.estimateNumber,
        date: data.date || prev.date,
        client: data.client || '',
        contact: data.contact || '',
        project: data.project || prev.project,
        email: data.email || '',
        terms: data.terms !== undefined ? data.terms : prev.terms,
        items: Array.isArray(data.items)
          ? data.items.map((itm: any, idx: number) => ({
              id: itm.id || `line_${Date.now()}_${idx}`,
              desc: itm.desc || `${idx + 1}. Item`,
              qty: itm.qty || 1,
              price: itm.price || 0,
              subtotal: (itm.qty || 1) * (itm.price || 0),
              imagePreview: itm.imagePreview || undefined,
              sourceSignName: itm.sourceSignName || undefined,
            }))
          : [],
        shipping: {
          enabled: !!data.shipping?.enabled,
          description: data.shipping?.description || 'Packaging & Freight charges',
          price: parseFloat(data.shipping?.price) || 0,
        },
        tax: {
          applied: !!data.tax?.applied,
          rate: parseFloat(data.tax?.rate) || 7.0,
        },
        imagePreview: data.imagePreview || undefined,
        logoPreview: data.logoPreview || prev.logoPreview,
      }));
    } catch {
      showToast('⚠️ Error parsing quote JSON file.');
    }
  };

  // Handle client selection from datalist
  const handleClientNameChange = (val: string) => {
    const cleanVal = val.trim().toLowerCase();
    const match = customers.find(c => c.company.trim().toLowerCase() === cleanVal);

    if (match) {
      const contactVal = match.contacts.length > 0 ? match.contacts[0] : '';
      setQuote(prev => ({
        ...prev,
        client: match.company,
        contact: contactVal,
        email: match.email || prev.email,
        terms: match.terms || prev.terms,
      }));
    } else {
      setQuote(prev => ({ ...prev, client: val }));
    }
  };

  const handleCustomerExcelUpload = (file: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames.includes('Sheet1') ? 'Sheet1' : workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rawRows: any[] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        if (rawRows.length < 1) return;

        const headers = rawRows[0].map((h: any) => String(h).trim().toLowerCase());
        const compIdx = headers.findIndex((h: string) => h === 'company' || h === 'customer');
        const primaryIdx = headers.findIndex((h: string) => h === 'primary contact');
        const firstIdx = headers.findIndex((h: string) => h === 'first name');
        const lastIdx = headers.findIndex((h: string) => h === 'last name');
        const secIdx = headers.findIndex((h: string) => h === 'secondary contact');
        const emailIdx = headers.findIndex((h: string) => h.includes('email') || h.includes('e-mail'));
        const colACIdx = 28;

        const customerMap: Record<string, Customer> = {};

        for (let i = 1; i < rawRows.length; i++) {
          const row = rawRows[i];
          if (!row || row.length === 0) continue;
          const comp = compIdx >= 0 ? String(row[compIdx] || '').trim() : String(row[0] || '').trim();
          if (!comp) continue;

          if (!customerMap[comp]) {
            customerMap[comp] = { company: comp, contacts: [], email: '', terms: '' };
          }

          const termsVal = row[colACIdx] !== undefined ? String(row[colACIdx]).trim() : '';
          if (termsVal && !customerMap[comp].terms) customerMap[comp].terms = termsVal;

          const emailVal = emailIdx >= 0 ? String(row[emailIdx] || '').trim() : '';
          if (emailVal && !customerMap[comp].email) customerMap[comp].email = emailVal;

          const primary = primaryIdx >= 0 ? String(row[primaryIdx] || '').trim() : '';
          const first = firstIdx >= 0 ? String(row[firstIdx] || '').trim() : '';
          const last = lastIdx >= 0 ? String(row[lastIdx] || '').trim() : '';
          const fullName = `${first} ${last}`.trim();
          const sec = secIdx >= 0 ? String(row[secIdx] || '').trim() : '';

          [primary, fullName, sec].forEach(cnt => {
            if (cnt && cnt.toLowerCase() !== 'nan' && !customerMap[comp].contacts.includes(cnt)) {
              customerMap[comp].contacts.push(cnt);
            }
          });
        }

        const list = Object.keys(customerMap).sort().map(k => customerMap[k]);
        if (list.length > 0) {
          setCustomers(list);
          setExcelStatus(`Loaded ${list.length} companies from ${file.name}`);
          showToast(`✓ Loaded ${list.length} companies from ${file.name}`);
        }
      } catch (err) {
        showToast('⚠️ Error parsing Customer List Excel file.');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const currentCustomer = customers.find(c => c.company.toLowerCase() === quote.client.toLowerCase());

  // Calculations
  const itemsSubtotal = quote.items.reduce((sum, itm) => sum + itm.qty * itm.price, 0);
  const shippingCost = quote.shipping.enabled ? quote.shipping.price : 0;
  const subtotal = itemsSubtotal + shippingCost;
  const taxAmount = quote.tax.applied ? subtotal * (quote.tax.rate / 100) : 0;
  const grandTotal = subtotal + taxAmount;

  const termsLower = (quote.terms || '').toLowerCase().trim();
  const isNetTerms = termsLower.includes('net');
  const depositRequired = isNetTerms ? 0 : grandTotal * 0.5;

  // Line item helpers
  const updateLine = (id: string, field: 'desc' | 'qty' | 'price' | 'imagePreview', val: any) => {
    setQuote(prev => {
      const updatedItems = prev.items.map(itm => {
        if (itm.id !== id) return itm;
        const updated = { ...itm, [field]: val };
        updated.subtotal = updated.qty * updated.price;
        return updated;
      });
      const allImgs = updatedItems.map(it => it.imagePreview).filter(Boolean) as string[];
      return {
        ...prev,
        items: updatedItems,
        images: allImgs,
        imagePreview: allImgs[0] || undefined,
      };
    });
  };

  const removeLine = (id: string) => {
    setQuote(prev => {
      const remainingItems = prev.items.filter(itm => itm.id !== id);
      const remainingImages = remainingItems.map(it => it.imagePreview).filter(Boolean) as string[];
      const renumberedItems = remainingItems.map((itm, idx) => {
        const cleanDesc = itm.desc.replace(/^\d+\.\s*/, '');
        return {
          ...itm,
          desc: `${idx + 1}. ${cleanDesc}`,
        };
      });
      return {
        ...prev,
        items: renumberedItems,
        images: remainingImages,
        imagePreview: remainingImages[0] || undefined,
      };
    });
  };

  const addManualLine = () => {
    const newItem: QuoteLineItem = {
      id: `line_${Date.now()}`,
      desc: `${quote.items.length + 1}. Custom Fabrication Item`,
      qty: 1,
      price: 0,
      subtotal: 0,
    };
    setQuote(prev => ({ ...prev, items: [...prev.items, newItem] }));
  };

  const applyImageBlobToLine = useCallback((lineId: string, blob: Blob) => {
    const reader = new FileReader();
    reader.onload = ev => {
      const dataUrl = ev.target?.result as string;
      if (dataUrl) {
        updateLine(lineId, 'imagePreview', dataUrl);
        setPasteTargetLineId(null);
        showToast('✓ Pasted clipboard image into line item!');
      }
    };
    reader.readAsDataURL(blob);
  }, []);

  const extractClipboardImageBlob = (data: DataTransfer | null): Blob | null => {
    if (!data) return null;
    if (data.items) {
      for (let i = 0; i < data.items.length; i++) {
        const item = data.items[i];
        if (item.type && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) return f;
        }
      }
    }
    if (data.files) {
      for (let i = 0; i < data.files.length; i++) {
        const f = data.files[i];
        if (f.type && f.type.startsWith('image/')) return f;
      }
    }
    return null;
  };

  useEffect(() => {
    if (!pasteTargetLineId) return;
    const onWindowPaste = (e: ClipboardEvent) => {
      const blob = extractClipboardImageBlob(e.clipboardData);
      if (blob) {
        e.preventDefault();
        applyImageBlobToLine(pasteTargetLineId, blob);
      }
    };
    const timer = setTimeout(() => setPasteTargetLineId(null), 15000);
    window.addEventListener('paste', onWindowPaste);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('paste', onWindowPaste);
    };
  }, [pasteTargetLineId, applyImageBlobToLine]);

  const handlePasteFromClipboard = async (lineId: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.read === 'function') {
      try {
        const clipItems = await navigator.clipboard.read();
        for (const clipItem of clipItems) {
          const imgType = clipItem.types.find(t => t.startsWith('image/'));
          if (imgType) {
            const blob = await clipItem.getType(imgType);
            applyImageBlobToLine(lineId, blob);
            return;
          }
        }
        showToast('⚠️ No image found on clipboard. Copy an image first or press Ctrl+V here.');
        setPasteTargetLineId(lineId);
        return;
      } catch {
        // Fallback to manual Ctrl+V / Cmd+V listener when clipboard.read permission is blocked
      }
    }
    setPasteTargetLineId(lineId);
    showToast('📋 Ready! Press Ctrl+V (or Cmd+V) now to paste clipboard image.');
  };

  // Filtered saved quotes from directory
  const filteredSavedQuotes = savedQuotesList.filter(fileName => {
    if (!savedQuoteSearch) return true;
    return fileName.toLowerCase().includes(savedQuoteSearch.toLowerCase().trim());
  });

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-lg border border-slate-700 flex items-center justify-between print:hidden">
          <span>{toastMsg}</span>
          <button type="button" onClick={() => setToastMsg(null)} className="text-slate-400 hover:text-white ml-2 text-xs">
            ✕
          </button>
        </div>
      )}

      {/* Embedded Iframe Notice Banner */}
      {isInIframe && (
        <div className="bg-amber-500 text-slate-950 px-4 py-2.5 rounded-xl font-medium text-xs flex items-center justify-between shadow-md print:hidden border border-amber-600 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="text-base">⚠️</span>
            <span>
              <strong>Embedded Preview Detected:</strong> Web browsers restrict direct local folder access (<code>showDirectoryPicker</code>) inside embedded iframes. Open the app in its own tab to authorize and save directly to your <code>F:\</code> folder.
            </span>
          </div>
          <button
            type="button"
            onClick={() => window.open(window.location.href, '_blank')}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg transition shadow-sm cursor-pointer shrink-0"
          >
            ↗ Open in Standalone Tab
          </button>
        </div>
      )}

      {/* 1. Storage Folder Connection Banner (Original EZQuote UI) */}
      <div className="bg-blue-50/90 border border-blue-200 p-3.5 rounded-xl flex items-center justify-between flex-wrap gap-3 shadow-sm print:hidden">
        <div className="text-xs">
          <strong className="text-slate-800">Storage Folder (F:\ or Local Drive):</strong>{' '}
          <span
            className={
              folderStatusColor === 'green'
                ? 'text-emerald-700 font-bold'
                : folderStatusColor === 'orange'
                ? 'text-amber-700 font-bold'
                : 'text-red-600 font-bold'
            }
          >
            {folderStatusText}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {isInIframe && (
            <button
              type="button"
              onClick={() => window.open(window.location.href, '_blank')}
              className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-md text-xs transition shadow-sm flex items-center gap-1 cursor-pointer"
              title="Open app in a top-level tab to allow Chrome direct access to F:\"
            >
              <span>↗</span>
              <span>Open in Full Tab</span>
            </button>
          )}
          <button
            type="button"
            onClick={selectStorageFolder}
            className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-md text-xs transition shadow-sm cursor-pointer"
          >
            📁 Select Storage Folder (F:\)
          </button>
          {pendingHandle && (
            <button
              type="button"
              onClick={reconnectFolder}
              className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-md text-xs transition shadow-sm cursor-pointer"
            >
              🔄 Reconnect Saved Folder
            </button>
          )}

          {/* Hidden HTML5 folder input for scanning directory files if needed */}
          <input
            ref={folderInputRef}
            type="file"
            // @ts-ignore
            webkitdirectory=""
            directory=""
            multiple
            className="hidden"
            onChange={e => handleFolderInputFiles(e.target.files)}
          />
        </div>
      </div>

      {/* 2. Action Bar Toolbar */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-2.5 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleStartNewQuote}
            className="px-3 py-1.5 bg-slate-700 hover:bg-slate-800 text-white font-bold rounded-md text-xs transition"
          >
            🆕 New Quote
          </button>
          <button
            type="button"
            onClick={handleCloneQuote}
            className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-md text-xs transition"
          >
            📋 Clone Quote
          </button>
          <button
            type="button"
            onClick={onAddFrom3DModel}
            className="px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-md text-xs transition shadow-sm flex items-center gap-1.5"
            title="Transfer active 3D sign dimensions, specs, and price to line items"
          >
            <span>➕</span>
            <span>Add from 3D Model ({currentSignName})</span>
          </button>
          <button
            type="button"
            onClick={() => excelFileRef.current?.click()}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-md text-xs transition"
            title="Import Excel Customer List (.xlsx)"
          >
            📁 Load Customer List.xlsx
          </button>
          <input
            ref={excelFileRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={e => e.target.files?.[0] && handleCustomerExcelUpload(e.target.files[0])}
          />
          <input
            ref={fallbackJsonInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={e => e.target.files?.[0] && handleFallbackFileLoad(e.target.files[0])}
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => saveQuoteToDirectory(false)}
            className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-md text-xs transition shadow-sm flex items-center gap-1"
          >
            <span>💾</span>
            <span>Save Quote to Folder</span>
          </button>
          <button
            type="button"
            onClick={() => exportQBIIF(false)}
            className="px-3 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white font-bold rounded-md text-xs transition flex items-center gap-1.5 shadow-sm"
            title="Export QuickBooks Desktop IIF Transaction File"
          >
            <span>📊</span>
            <span>Export QB Desktop IIF</span>
          </button>
          <button
            type="button"
            onClick={printAndSavePDF}
            className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-md text-xs transition shadow-md flex items-center gap-1.5 cursor-pointer"
            title="Auto-saves matching JSON and IIF files with estimate number to directory, then opens Print / Save PDF dialog"
          >
            <span>🖨️</span>
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {excelStatus && (
        <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 print:hidden">
          {excelStatus}
        </div>
      )}

      {/* 3. Saved Quotes Search and Dropdown */}
      {savedQuotesList.length > 0 && (
        <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl flex flex-col gap-2.5 print:hidden">
          <div className="flex items-center gap-3">
            <label className="text-xs font-bold text-slate-700 w-44 shrink-0">Search Saved Quotes:</label>
            <input
              type="text"
              value={savedQuoteSearch}
              onChange={e => setSavedQuoteSearch(e.target.value)}
              placeholder="Filter by Estimate #, Client, or Project..."
              className="flex-1 border border-slate-300 rounded px-2.5 py-1 text-xs bg-white focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="flex items-center gap-3">
            <label className="text-xs font-bold text-slate-700 w-44 shrink-0">Select Saved Quote:</label>
            <select
              value={selectedSavedQuote}
              onChange={e => {
                setSelectedSavedQuote(e.target.value);
                loadSelectedQuoteFromDirectory(e.target.value);
              }}
              className="flex-1 border border-slate-300 rounded px-2.5 py-1 text-xs bg-white font-mono"
            >
              <option value="">-- Select Saved File from Folder ({savedQuotesList.length} files) --</option>
              {filteredSavedQuotes.map(fileName => (
                <option key={fileName} value={fileName}>
                  {fileName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => loadSelectedQuoteFromDirectory(selectedSavedQuote)}
              disabled={!selectedSavedQuote}
              className="px-3 py-1 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold rounded text-xs transition"
            >
              📂 Open Selected
            </button>
          </div>
        </div>
      )}

      {/* 4. Main Estimate Sheet / Card */}
      <div
        id="printEstimateArea"
        className="bg-white p-8 md:p-10 rounded-xl border border-slate-200 shadow-xl max-w-4xl mx-auto w-full text-slate-800 print:p-0 print:border-none print:shadow-none"
      >
        {/* Header Row: Logo (same height as address text) + Address on Left, Estimate Meta on Right */}
        <div className="flex flex-row justify-between items-start gap-4 border-b-2 border-slate-200 pb-4 mb-4 print:pb-3 print:mb-3">
          <div className="flex items-center gap-4 print:gap-3">
            {/* Logo Display matching total height of Company Info text block (h-28 = 112px) */}
            <div className="relative group h-28 w-auto shrink-0 rounded-lg flex items-center justify-center border border-slate-200 print:border-none overflow-hidden bg-white p-1 print:p-0">
              <img
                src={
                  quote.logoPreview && quote.logoPreview !== '/assets/aistudio/image_710cc64f.png'
                    ? quote.logoPreview
                    : '/capitol-design-logo.png'
                }
                alt="Capitol Design Logo"
                className="h-full w-auto max-w-[160px] object-contain"
              />
              <button
                type="button"
                onClick={() => logoFileRef.current?.click()}
                className="absolute inset-0 bg-black/50 text-white text-[10px] font-bold opacity-0 group-hover:opacity-100 transition print:hidden flex items-center justify-center p-1 text-center"
              >
                Change Logo
              </button>
              <input
                ref={logoFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = ev => {
                    const logoUrl = ev.target?.result as string;
                    setQuote(prev => ({ ...prev, logoPreview: logoUrl }));
                    try {
                      localStorage.setItem('ezquote_saved_company_logo', logoUrl);
                    } catch {}
                    showToast('✓ Logo updated and saved for all future quotes!');
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </div>

            {/* Company Info (112px total height to match h-28 logo) */}
            <div className="text-xs leading-[18px] text-slate-600 flex flex-col justify-center">
              <div className="text-base leading-[22px] font-extrabold text-slate-900">Capitol Design</div>
              <div>1021 Industrial Ct</div>
              <div>Lexington, SC 29072</div>
              <div>Ph: (803) 808-1600 · Fax: (803) 808-1601</div>
              <div>Email: martinh@capitoldesign.net</div>
              <div>Web: www.sandblastedsigns.com</div>
            </div>
          </div>

          {/* Estimate Meta (always right-aligned next to Company Info) */}
          <div className="text-right flex flex-col items-end gap-1 shrink-0">
            <h1 className="text-2xl font-black text-blue-900 tracking-tight leading-none print:text-xl">ESTIMATE</h1>
            <div className="flex items-center justify-end gap-1.5 text-xs font-semibold text-slate-700">
              <span>Estimate #:</span>
              <input
                type="text"
                value={quote.estimateNumber}
                onChange={e => setQuote(prev => ({ ...prev, estimateNumber: e.target.value }))}
                className="w-24 font-mono font-bold text-slate-900 border border-dashed border-slate-300 rounded px-1.5 py-0.5 text-right print:hidden"
              />
              <span className="hidden print:inline font-mono font-bold text-slate-900">
                {quote.estimateNumber}
              </span>
            </div>
            <div className="text-xs text-slate-600">
              <span className="font-semibold text-slate-700">Date:</span> {quote.date}
            </div>
          </div>
        </div>

        {/* Client Section (2 columns -> 4 fields on 2 lines both on screen and in PDF) */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 mb-4 print:p-2.5 print:mb-3 relative">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 print:mb-1.5 flex items-center justify-between">
            <span>Client & Project Details</span>
            <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded text-[10px] print:hidden">
              Optional for quick fabrication costing
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-6 gap-y-2 print:gap-x-4 print:gap-y-1 text-xs">
            {/* Row 1 Left: Prepared For */}
            <div className="flex items-center gap-2 min-w-0">
              <label className="w-24 print:w-20 font-bold text-slate-700 shrink-0">Prepared For:</label>
              <div className="flex-1 relative min-w-0">
                <input
                  type="text"
                  list="customerDatalist"
                  value={quote.client}
                  onChange={e => handleClientNameChange(e.target.value)}
                  placeholder="Enter or select company..."
                  className="w-full border border-dashed border-slate-300 rounded px-2.5 py-1 bg-white font-medium text-slate-900 print:hidden"
                />
                <span className="hidden print:block font-medium text-slate-900 truncate">{quote.client}</span>
                <datalist id="customerDatalist">
                  {customers.map((c, i) => (
                    <option key={i} value={c.company} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Row 1 Right: Project */}
            <div className="flex items-center gap-2 min-w-0">
              <label className="w-16 print:w-14 font-bold text-slate-700 shrink-0">Project:</label>
              <div className="flex-1 min-w-0">
                <input
                  type="text"
                  value={quote.project}
                  onChange={e => setQuote(prev => ({ ...prev, project: e.target.value }))}
                  placeholder="Project Title"
                  className="w-full border border-dashed border-slate-300 rounded px-2.5 py-1 bg-white font-medium print:hidden"
                />
                <span className="hidden print:block font-medium text-slate-900 truncate">{quote.project}</span>
              </div>
            </div>

            {/* Row 2 Left: Contact */}
            <div className="flex items-center gap-2 min-w-0">
              <label className="w-24 print:w-20 font-bold text-slate-700 shrink-0">Contact:</label>
              <div className="flex-1 min-w-0">
                {currentCustomer && currentCustomer.contacts.length > 1 ? (
                  <select
                    value={quote.contact}
                    onChange={e => setQuote(prev => ({ ...prev, contact: e.target.value }))}
                    className="w-full border border-dashed border-slate-300 rounded px-2 py-1 bg-white font-medium print:hidden"
                  >
                    {currentCustomer.contacts.map((cnt, i) => (
                      <option key={i} value={cnt}>
                        {cnt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={quote.contact}
                    onChange={e => setQuote(prev => ({ ...prev, contact: e.target.value }))}
                    placeholder="Contact Person"
                    className="w-full border border-dashed border-slate-300 rounded px-2.5 py-1 bg-white font-medium print:hidden"
                  />
                )}
                <span className="hidden print:block font-medium text-slate-900 truncate">{quote.contact}</span>
              </div>
            </div>

            {/* Row 2 Right: Email */}
            <div className="flex items-center gap-2 min-w-0">
              <label className="w-16 print:w-14 font-bold text-slate-700 shrink-0">Email:</label>
              <div className="flex-1 min-w-0">
                <input
                  type="email"
                  value={quote.email}
                  onChange={e => setQuote(prev => ({ ...prev, email: e.target.value }))}
                  placeholder="contact@company.com"
                  className="w-full border border-dashed border-slate-300 rounded px-2.5 py-1 bg-white font-medium print:hidden"
                />
                <span className="hidden print:block font-medium text-slate-900 truncate">{quote.email}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Dynamic Product Line Items Table */}
        <div className="mb-4 print:mb-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-sm text-slate-900">Line Items</span>
            <button
              type="button"
              onClick={addManualLine}
              className="text-xs font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-3 py-1 rounded transition print:hidden"
            >
              + Add Custom Line Item
            </button>
          </div>

          {quote.items.length === 0 ? (
            <div className="text-center py-8 border-2 border-dashed border-slate-200 rounded-lg text-slate-400 text-xs italic">
              No line items added yet. Click &quot;Add from 3D Model&quot; above to import your sign design, or add a custom item.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-blue-50/80 text-blue-950 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 print:py-1.5 print:px-2">Description</th>
                    <th className="py-2 px-3 w-16 text-center print:py-1.5 print:px-2">Qty</th>
                    <th className="py-2 px-3 w-24 text-right print:py-1.5 print:px-2">Unit Price</th>
                    <th className="py-2 px-3 w-24 text-right print:py-1.5 print:px-2">Subtotal</th>
                    <th className="py-2 px-3 w-12 text-center print:hidden"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {quote.items.map(item => (
                    <tr key={item.id} className="hover:bg-slate-50/50 break-inside-avoid">
                      <td className="py-2.5 px-3 print:py-2 print:px-2">
                        <div className="flex items-start gap-3 print:gap-2.5">
                          <div className={`flex flex-col gap-1 shrink-0 ${item.imagePreview ? '' : 'print:hidden'}`}>
                            {item.imagePreview ? (
                              <div
                                tabIndex={0}
                                onPaste={e => {
                                  const blob = extractClipboardImageBlob(e.clipboardData);
                                  if (blob) {
                                    e.preventDefault();
                                    applyImageBlobToLine(item.id, blob);
                                  }
                                }}
                                className={`relative group shrink-0 w-44 h-44 print:w-32 print:h-32 rounded border bg-slate-50 overflow-hidden shadow-xs outline-none ${
                                  pasteTargetLineId === item.id
                                    ? 'border-amber-500 ring-2 ring-amber-400'
                                    : 'border-slate-200'
                                }`}
                                title="Click and press Ctrl+V to paste a replacement image from clipboard"
                              >
                                <img
                                  src={item.imagePreview}
                                  alt={item.sourceSignName || 'Sign preview'}
                                  className="w-full h-full object-contain"
                                />
                                {pasteTargetLineId === item.id && (
                                  <div className="absolute inset-0 bg-amber-950/80 text-amber-200 text-[10px] font-bold flex items-center justify-center p-2 text-center print:hidden">
                                    Press Ctrl+V (Cmd+V) to paste clipboard image
                                  </div>
                                )}
                                <div className="absolute inset-0 bg-slate-900/75 text-white opacity-0 group-hover:opacity-100 transition print:hidden flex flex-col items-center justify-center gap-1.5 p-2">
                                  <button
                                    type="button"
                                    onClick={() => handlePasteFromClipboard(item.id)}
                                    className="w-full py-1 px-2 rounded bg-amber-400 hover:bg-amber-300 text-slate-900 text-[10px] font-extrabold cursor-pointer transition"
                                    title="Override image by pasting from clipboard"
                                  >
                                    📋 Paste Clipboard
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRefresh3DSnapshot(item.id)}
                                    className="w-full py-1 px-2 rounded bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold cursor-pointer transition"
                                    title="Update snapshot with current 3D model view"
                                  >
                                    📸 Retake 3D View
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateLine(item.id, 'imagePreview', undefined)}
                                    className="w-full py-1 px-2 rounded bg-red-600/90 hover:bg-red-600 text-white text-[10px] font-bold cursor-pointer transition"
                                    title="Remove image from this line item"
                                  >
                                    🗑 Remove Image
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div
                                tabIndex={0}
                                onPaste={e => {
                                  const blob = extractClipboardImageBlob(e.clipboardData);
                                  if (blob) {
                                    e.preventDefault();
                                    applyImageBlobToLine(item.id, blob);
                                  }
                                }}
                                className={`w-44 h-[120px] rounded border-2 border-dashed flex flex-col items-center justify-center gap-1.5 p-2 text-center outline-none transition print:hidden ${
                                  pasteTargetLineId === item.id
                                    ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-300'
                                    : 'border-slate-300 bg-slate-50/80 hover:border-blue-400'
                                }`}
                                title="Click and press Ctrl+V, or click Paste Image below"
                              >
                                <button
                                  type="button"
                                  onClick={() => handlePasteFromClipboard(item.id)}
                                  className="px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-900 text-[10px] font-extrabold shadow-xs cursor-pointer transition"
                                >
                                  📋 Paste CB Image
                                </button>
                                <span className="text-[9px] text-slate-500 font-medium leading-tight">
                                  {pasteTargetLineId === item.id
                                    ? 'Press Ctrl+V / Cmd+V now'
                                    : 'or click box & Ctrl+V'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onRefresh3DSnapshot(item.id)}
                                  className="text-[9px] font-bold text-blue-700 hover:text-blue-900 underline cursor-pointer"
                                  title="Capture image from 3D Viewport"
                                >
                                  📸 Use 3D View
                                </button>
                              </div>
                            )}

                            {item.imagePreview && (
                              <div className="flex items-center gap-1 print:hidden">
                                <button
                                  type="button"
                                  onClick={() => handlePasteFromClipboard(item.id)}
                                  className="flex-1 py-0.5 px-1.5 rounded bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-[10px] font-bold cursor-pointer transition"
                                  title="Paste image from clipboard to override"
                                >
                                  📋 Paste CB
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRefresh3DSnapshot(item.id)}
                                  className="py-0.5 px-1.5 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-[10px] font-bold cursor-pointer transition"
                                  title="Use current 3D model snapshot"
                                >
                                  📸 3D
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateLine(item.id, 'imagePreview', undefined)}
                                  className="py-0.5 px-1.5 rounded bg-slate-100 hover:bg-red-100 border border-slate-200 hover:border-red-300 text-slate-600 hover:text-red-700 text-[10px] font-bold cursor-pointer transition"
                                  title="Remove image"
                                >
                                  ✕
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <textarea
                              value={item.desc}
                              onChange={e => {
                                updateLine(item.id, 'desc', e.target.value);
                                e.target.style.height = 'auto';
                                e.target.style.height = `${e.target.scrollHeight}px`;
                              }}
                              onPaste={e => {
                                const blob = extractClipboardImageBlob(e.clipboardData);
                                const plain = e.clipboardData?.getData('text/plain');
                                if (blob && !plain) {
                                  e.preventDefault();
                                  applyImageBlobToLine(item.id, blob);
                                }
                              }}
                              ref={el => {
                                if (el) {
                                  el.style.height = 'auto';
                                  el.style.height = `${Math.max(el.scrollHeight, 120)}px`;
                                }
                              }}
                              className="w-full border border-slate-200 focus:border-blue-600 rounded p-2 font-semibold text-slate-800 text-xs outline-none bg-slate-50/50 hover:bg-white focus:bg-white transition overflow-hidden resize-none leading-relaxed print:hidden"
                              style={{ minHeight: '120px' }}
                            />
                            <div className="hidden print:block font-semibold text-slate-800 text-[11px] leading-snug whitespace-pre-wrap">
                              {item.desc}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center align-top print:py-2 print:px-2">
                        <input
                          type="number"
                          min="1"
                          value={item.qty}
                          onChange={e => updateLine(item.id, 'qty', Math.max(1, parseInt(e.target.value, 10) || 1))}
                          className="w-16 border border-slate-200 rounded px-1.5 py-1 text-center font-bold print:hidden"
                        />
                        <span className="hidden print:inline font-bold text-slate-900">{item.qty}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right align-top font-mono print:py-2 print:px-2">
                        <div className="flex items-center justify-end gap-1 print:hidden">
                          <span>$</span>
                          <input
                            type="number"
                            step="0.01"
                            value={item.price}
                            onChange={e => updateLine(item.id, 'price', parseFloat(e.target.value) || 0)}
                            className="w-24 border border-slate-200 rounded px-1.5 py-1 text-right font-bold"
                          />
                        </div>
                        <span className="hidden print:inline font-mono font-bold text-slate-900">
                          ${item.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right align-top font-mono font-bold text-slate-900 pt-3 print:py-2 print:px-2">
                        ${(item.qty * item.price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-center align-top print:hidden">
                        <button
                          type="button"
                          onClick={() => removeLine(item.id)}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1 rounded font-bold"
                          title="Remove Line"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Optional Packaging & Shipping Line */}
        <div className="mb-4 print:mb-3 flex flex-col gap-2">
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer print:hidden">
            <input
              type="checkbox"
              checked={quote.shipping.enabled}
              onChange={e =>
                setQuote(prev => ({
                  ...prev,
                  shipping: { ...prev.shipping, enabled: e.target.checked },
                }))
              }
              className="rounded text-blue-600"
            />
            Include Packaging & Shipping Line Item
          </label>

          {quote.shipping.enabled && (
            <div className="border border-slate-200 rounded-lg p-3 print:p-2 bg-slate-50 flex items-center justify-between gap-4 text-xs">
              <input
                type="text"
                value={quote.shipping.description}
                onChange={e =>
                  setQuote(prev => ({
                    ...prev,
                    shipping: { ...prev.shipping, description: e.target.value },
                  }))
                }
                placeholder="Packaging & Freight details..."
                className="flex-1 border border-slate-300 rounded px-2.5 py-1 bg-white font-medium print:hidden"
              />
              <span className="hidden print:inline font-medium text-slate-900">{quote.shipping.description}</span>
              <div className="flex items-center gap-1 font-mono font-bold print:hidden">
                <span>$</span>
                <input
                  type="number"
                  step="0.01"
                  value={quote.shipping.price}
                  onChange={e =>
                    setQuote(prev => ({
                      ...prev,
                      shipping: { ...prev.shipping, price: parseFloat(e.target.value) || 0 },
                    }))
                  }
                  className="w-24 border border-slate-300 rounded px-2 py-1 text-right bg-white"
                />
              </div>
              <span className="hidden print:inline font-mono font-bold text-slate-900">
                ${quote.shipping.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          )}
        </div>

        {/* Footer: Static Notes & Totals (2 columns in both screen & print) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-6 print:gap-4 border-t border-slate-200 pt-4 print:pt-3 break-inside-avoid">
          {/* Notes Box */}
          <div className="text-[11px] print:text-[10px] text-slate-500 leading-relaxed print:leading-snug space-y-1 print:space-y-0.5">
            <div className="font-bold text-slate-700">Estimate Terms & Conditions:</div>
            <div>• All freight quotes are estimates only and will be finalized at the time of shipping based on current market rates.</div>
            <div>• Freight has been quoted under the presumption of being shipped to a commercial address with unloading capabilities. Please inform us if lift-gate service is required.</div>
            <div>• Customer pick-up items do not include packaging or crating unless requested.</div>
            <div>• 3 Square Foot unit price minimum applies on dimensional fabrication.</div>
            <div>• Estimate valid for 30 days from issued date.</div>
          </div>

          {/* Totals Table */}
          <div className="flex flex-col items-end text-xs">
            <div className="w-full max-w-xs space-y-1.5 print:space-y-1">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-600">Subtotal:</span>
                <span className="font-mono font-bold text-slate-900">${subtotal.toFixed(2)}</span>
              </div>

              <div className="flex justify-between items-center py-1 border-b border-slate-100">
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-600 print:pointer-events-none">
                  <input
                    type="checkbox"
                    checked={quote.tax.applied}
                    onChange={e =>
                      setQuote(prev => ({
                        ...prev,
                        tax: { ...prev.tax, applied: e.target.checked },
                      }))
                    }
                    className="rounded text-blue-600 print:hidden"
                  />
                  <span>Sales Tax ({quote.tax.rate}%):</span>
                </label>
                <span className="font-mono font-bold text-slate-900">${taxAmount.toFixed(2)}</span>
              </div>

              <div className="flex justify-between py-2 print:py-1.5 border-t-2 border-slate-900 text-sm font-black text-blue-900">
                <span>Total:</span>
                <span className="font-mono">
                  ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              <div className="flex justify-between py-1.5 print:py-1 bg-blue-50/60 px-2 rounded text-slate-700 text-[11px] font-semibold">
                <span>{isNetTerms ? `Terms: ${quote.terms}` : 'Deposit Required (50%):'}</span>
                <span className="font-mono font-bold text-blue-950">${depositRequired.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
