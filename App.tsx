
import React, { useState, useEffect, useCallback } from 'react';
import { ImageUploader } from './components/ImageUploader';
import { ImageCropper } from './components/ImageCropper';
import { ProcessingStatus, ScanSettings, Point } from './types';
import { processImage, warpPerspective } from './utils/imageProcessor';
import { extractTextFromImage, detectDocumentCorners } from './services/geminiService';
import { 
  Loader2, 
  ArrowLeft, 
  Wand2, 
  FileType, 
  Sliders, 
  Copy, 
  Crop
} from 'lucide-react';

const App: React.FC = () => {
  // State
  const [rawImage, setRawImage] = useState<string | null>(null); // The raw upload
  const [warpedImage, setWarpedImage] = useState<string | null>(null); // Post-warp, Pre-filter
  const [processedImage, setProcessedImage] = useState<string | null>(null); // Final Result
  const [extractedText, setExtractedText] = useState<string>("");
  const [status, setStatus] = useState<ProcessingStatus>(ProcessingStatus.IDLE);
  const [activeTab, setActiveTab] = useState<'scan' | 'ocr'>('scan');
  
  // Cropping State
  const [showCropper, setShowCropper] = useState(false);
  const [detectedCorners, setDetectedCorners] = useState<Point[]>([
    {x: 0.2, y: 0.2}, {x: 0.8, y: 0.2}, {x: 0.8, y: 0.8}, {x: 0.2, y: 0.8}
  ]);
  
  // Image Processing Settings
  const [settings, setSettings] = useState<ScanSettings>({
    threshold: 150,
    contrast: 50,
    brightness: 10,
    grayscale: true
  });
  const [showSettings, setShowSettings] = useState(false);

  // Step 1: Handle initial image selection & Auto-detect corners
  const handleImageSelect = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      if (e.target?.result) {
        const result = e.target.result as string;
        setRawImage(result);
        setStatus(ProcessingStatus.DETECTING_CORNERS);
        
        // Attempt auto-detection via Gemini
        const corners = await detectDocumentCorners(result);
        if (corners) {
          setDetectedCorners(corners);
        } else {
          // Default to slightly indented rect if AI fails
          setDetectedCorners([
             {x: 0.1, y: 0.1}, {x: 0.9, y: 0.1}, {x: 0.9, y: 0.9}, {x: 0.1, y: 0.9}
          ]);
        }
        
        setStatus(ProcessingStatus.IDLE);
        setShowCropper(true);
      }
    };
    reader.readAsDataURL(file);
  };

  // Step 2: Confirm Crop -> Warp Image
  const handleCropConfirm = async (corners: Point[]) => {
    if (!rawImage) return;
    setShowCropper(false);
    setStatus(ProcessingStatus.PROCESSING_IMAGE);
    
    try {
      // 1. Warp
      // Convert normalized corners to pixels inside the warp function logic (it usually needs source size, but our function handles normalized if we passed them right, 
      // actually our warpPerspective expects source pixels coords usually, but let's adjust logic to receive normalized in App or Warp func.
      // NOTE: Our `detectDocumentCorners` returns normalized. `ImageCropper` uses normalized. 
      // We need to convert normalized to pixels for `warpPerspective` inside `utils` OR here.
      // Let's do it inside `warpPerspective`? No, `warpPerspective` is generic. Let's map here.
      
      const img = new Image();
      img.src = rawImage;
      await new Promise((r) => { img.onload = r; });
      
      const pixelCorners = corners.map(p => ({
        x: p.x * img.width,
        y: p.y * img.height
      }));

      const warped = await warpPerspective(rawImage, pixelCorners);
      setWarpedImage(warped);
      
      // 2. Apply Initial Filters
      const processed = await processImage(warped, settings);
      setProcessedImage(processed);
      setStatus(ProcessingStatus.IDLE);
    } catch (e) {
      console.error(e);
      setStatus(ProcessingStatus.ERROR);
    }
  };

  // Effect: Apply filters when settings change (on the warped image)
  useEffect(() => {
    if (warpedImage && status === ProcessingStatus.IDLE && !showCropper) {
      // Debounce
      const timer = setTimeout(async () => {
         const result = await processImage(warpedImage, settings);
         setProcessedImage(result);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [settings, warpedImage]); // Removed status dependency to avoid loops, logic handled carefully

  const updateSettings = (newSettings: Partial<ScanSettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
  };

  // Step 3: OCR
  const handleOCR = async () => {
    if (!processedImage) return;
    
    setActiveTab('ocr');
    setStatus(ProcessingStatus.EXTRACTING_TEXT);
    
    try {
      const text = await extractTextFromImage(processedImage);
      setExtractedText(text);
      setStatus(ProcessingStatus.COMPLETED);
    } catch (error) {
      console.error(error);
      setExtractedText("Error extracting text. Please check your API key or internet connection.");
      setStatus(ProcessingStatus.ERROR);
    }
  };

  const resetApp = () => {
    setRawImage(null);
    setWarpedImage(null);
    setProcessedImage(null);
    setExtractedText("");
    setStatus(ProcessingStatus.IDLE);
    setActiveTab('scan');
    setShowCropper(false);
    setSettings({
        threshold: 150,
        contrast: 50,
        brightness: 10,
        grayscale: true
    });
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(extractedText);
  };

  // Loading Screen during Auto-Detect
  if (status === ProcessingStatus.DETECTING_CORNERS) {
     return (
       <div className="h-screen w-full bg-slate-900 flex flex-col items-center justify-center text-white space-y-4">
          <Loader2 className="w-12 h-12 animate-spin text-blue-500" />
          <h2 className="text-xl font-semibold">Auto-detecting edges...</h2>
          <p className="text-slate-400 text-sm">Using Gemini Vision AI</p>
       </div>
     );
  }

  // Cropper View
  if (showCropper && rawImage) {
    return (
      <ImageCropper 
        imageSrc={rawImage} 
        initialCorners={detectedCorners}
        onConfirm={handleCropConfirm}
        onCancel={resetApp}
      />
    );
  }

  // Initial Upload View
  if (!rawImage) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold">D</div>
            <h1 className="text-xl font-bold text-slate-800">DocuScan AI</h1>
          </div>
        </header>
        <main className="flex-1 container mx-auto max-w-4xl p-6 flex flex-col">
           <div className="flex-1 flex flex-col justify-center">
              <div className="text-center mb-8">
                <h2 className="text-3xl font-bold text-slate-900 mb-4">Intelligent Document Scanner</h2>
                <p className="text-slate-600 max-w-lg mx-auto">
                  Auto-edge detection, perspective correction, and smart OCR for Arabic & English.
                </p>
              </div>
              <div className="h-64 md:h-80 w-full">
                <ImageUploader onImageSelect={handleImageSelect} />
              </div>
           </div>
        </main>
      </div>
    );
  }

  // Main Scan/Editor View
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col h-screen">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shrink-0">
        <button 
          onClick={resetApp}
          className="p-2 hover:bg-slate-100 rounded-full text-slate-600"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            onClick={() => setActiveTab('scan')}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
              activeTab === 'scan' 
                ? 'bg-white text-blue-600 shadow-sm' 
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Scan & Enhance
          </button>
          <button
            onClick={() => setActiveTab('ocr')}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
              activeTab === 'ocr' 
                ? 'bg-white text-blue-600 shadow-sm' 
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Extract Text (OCR)
          </button>
        </div>
        <button 
           onClick={handleOCR}
           disabled={status === ProcessingStatus.EXTRACTING_TEXT || activeTab === 'ocr'}
           className={`flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}
        >
           {status === ProcessingStatus.EXTRACTING_TEXT ? (
             <Loader2 className="w-4 h-4 animate-spin" />
           ) : (
             <FileType className="w-4 h-4" />
           )}
           <span className="hidden sm:inline">Extract Text</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden relative flex flex-col md:flex-row">
        
        {/* Editor View (Scan Tab) */}
        <div className={`flex-1 relative bg-slate-100 p-4 flex flex-col items-center justify-center ${activeTab === 'scan' ? 'flex' : 'hidden md:flex'}`}>
            <div className="relative w-full h-full flex items-center justify-center">
              {/* Image Container */}
              <div className="relative max-w-full max-h-full shadow-lg rounded-lg overflow-hidden bg-white">
                 <img 
                   src={processedImage || ""} 
                   alt="Document" 
                   className="max-w-full max-h-[calc(100vh-200px)] object-contain"
                 />
                 {/* Loading Overlay for Filter processing */}
                 {!processedImage && status === ProcessingStatus.PROCESSING_IMAGE && (
                   <div className="absolute inset-0 bg-black/10 flex items-center justify-center backdrop-blur-[1px]">
                     <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                   </div>
                 )}
              </div>
              
              {/* Re-Crop Button */}
              <button 
                onClick={() => setShowCropper(true)}
                className="absolute top-4 right-4 bg-white/90 p-2 rounded-lg shadow text-slate-700 hover:text-blue-600 hover:bg-white transition-colors"
                title="Re-crop"
              >
                <Crop className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile Floating Settings Toggle */}
            <button 
              onClick={() => setShowSettings(!showSettings)}
              className="md:hidden absolute bottom-6 right-6 w-12 h-12 bg-slate-900 text-white rounded-full flex items-center justify-center shadow-xl z-20"
            >
              <Sliders className="w-5 h-5" />
            </button>

            {/* Settings Panel */}
            <div className={`
               absolute md:static bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md md:bg-white border-t border-slate-200 p-4 z-10 transition-transform duration-300 ease-in-out
               ${showSettings ? 'translate-y-0' : 'translate-y-full md:translate-y-0'}
               md:w-full md:border-t-0 md:border-r-0 md:bg-transparent md:backdrop-blur-none
            `}>
               <div className="max-w-3xl mx-auto bg-white md:rounded-xl md:shadow-sm md:border md:border-slate-200 p-4 space-y-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                      <Wand2 className="w-4 h-4 text-blue-500" /> Filter Settings
                    </h3>
                    <button 
                       onClick={() => updateSettings({ grayscale: !settings.grayscale })}
                       className={`text-xs px-3 py-1.5 rounded-md border font-medium transition-colors ${settings.grayscale ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}`}
                    >
                      {settings.grayscale ? "B&W Mode" : "Color Mode"}
                    </button>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="space-y-2">
                       <div className="flex justify-between">
                         <label className="text-xs font-medium text-slate-500">Brightness</label>
                         <span className="text-xs text-slate-700 font-mono bg-slate-100 px-1.5 rounded">{settings.brightness}</span>
                       </div>
                       <input 
                         type="range" min="-100" max="100" 
                         value={settings.brightness}
                         onChange={(e) => updateSettings({ brightness: Number(e.target.value) })}
                         className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                       />
                    </div>
                    <div className="space-y-2">
                       <div className="flex justify-between">
                         <label className="text-xs font-medium text-slate-500">Contrast</label>
                         <span className="text-xs text-slate-700 font-mono bg-slate-100 px-1.5 rounded">{settings.contrast}</span>
                       </div>
                       <input 
                         type="range" min="0" max="200" 
                         value={settings.contrast}
                         onChange={(e) => updateSettings({ contrast: Number(e.target.value) })}
                         className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                       />
                    </div>
                     <div className="space-y-2">
                       <div className="flex justify-between">
                         <label className="text-xs font-medium text-slate-500">Threshold (Clean)</label>
                         <span className="text-xs text-slate-700 font-mono bg-slate-100 px-1.5 rounded">{settings.threshold}</span>
                       </div>
                       <input 
                         type="range" min="0" max="255" 
                         value={settings.threshold}
                         onChange={(e) => updateSettings({ threshold: Number(e.target.value) })}
                         className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                       />
                    </div>
                  </div>
               </div>
            </div>
        </div>

        {/* OCR Result View */}
        <div className={`
           absolute inset-0 z-20 bg-white flex flex-col md:static md:w-1/2 md:border-l border-slate-200
           transition-transform duration-300
           ${activeTab === 'ocr' ? 'translate-x-0' : 'translate-x-full md:translate-x-0 md:block'}
        `}>
           <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
             <h3 className="font-semibold text-slate-800 flex items-center gap-2">
               <FileType className="w-4 h-4 text-blue-600" /> Smart OCR Results
             </h3>
             <div className="flex gap-2">
                <button 
                  onClick={copyToClipboard}
                  className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                  title="Copy to clipboard"
                >
                  <Copy className="w-4 h-4" />
                </button>
             </div>
           </div>
           
           <div className="flex-1 p-6 overflow-y-auto bg-white">
              {status === ProcessingStatus.EXTRACTING_TEXT ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-3">
                   <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                   <p className="text-sm">Intelligently extracting content...</p>
                   <p className="text-xs text-slate-300">Filtering template text</p>
                </div>
              ) : extractedText ? (
                <div 
                  className="prose prose-slate max-w-none whitespace-pre-wrap font-mono text-sm text-slate-700"
                  dir="auto" 
                >
                  {extractedText}
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-2">
                   <FileType className="w-10 h-10 text-slate-200" />
                   <p className="text-sm">Scan image first, then click "Extract Text"</p>
                </div>
              )}
           </div>
        </div>

      </main>
    </div>
  );
};

export default App;
