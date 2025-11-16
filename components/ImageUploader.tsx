import React, { useRef } from 'react';
import { Upload, Camera } from 'lucide-react';

interface ImageUploaderProps {
  onImageSelect: (file: File) => void;
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({ onImageSelect }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onImageSelect(e.target.files[0]);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center h-full p-6 border-2 border-dashed border-slate-300 rounded-2xl bg-slate-50 hover:bg-slate-100 transition-colors">
      <div className="bg-blue-100 p-4 rounded-full mb-4">
        <Upload className="w-10 h-10 text-blue-600" />
      </div>
      <h3 className="text-lg font-semibold text-slate-700 mb-2">Upload Document</h3>
      <p className="text-slate-500 text-center mb-6 max-w-xs">
        Select an image from your gallery or take a photo of a document to scan.
      </p>

      <div className="flex gap-4 w-full max-w-md">
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex-1 flex items-center justify-center gap-2 bg-white border border-slate-300 text-slate-700 py-3 px-4 rounded-xl shadow-sm hover:bg-slate-50 hover:shadow-md transition-all font-medium"
        >
          <Upload className="w-5 h-5" />
          Gallery
        </button>
        <button
          onClick={() => cameraInputRef.current?.click()}
          className="flex-1 flex items-center justify-center gap-2 bg-blue-600 text-white py-3 px-4 rounded-xl shadow-sm hover:bg-blue-700 hover:shadow-md transition-all font-medium"
        >
          <Camera className="w-5 h-5" />
          Camera
        </button>
      </div>

      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="image/*"
        onChange={handleFileChange}
      />
      
      {/* Capture attribute allows opening camera directly on mobile */}
      <input
        type="file"
        ref={cameraInputRef}
        className="hidden"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
      />
    </div>
  );
};