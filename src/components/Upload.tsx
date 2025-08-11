import React, { useState } from 'react';
import axios from 'axios';

interface UploadModalProps {
  sessionId: string;
  onFilesUploaded: () => void;
  onClose: () => void;
  existingFilenames: string[];
  onDuplicateDetected: (message: string, onContinue: () => void) => void;
  setIsUploading: React.Dispatch<React.SetStateAction<boolean>>;
}

const SUPPORTED_FORMATS: Record<
  string,
  { primaryExt: string; required: string[]; optional?: string[] }
> = {
  Shapefile: {
    primaryExt: '.shp',
    required: ['.shx', '.dbf', '.prj'],
    optional: [
      '.sbn', '.sbx', '.fbn', '.fbx',
      '.ain', '.aih', '.atx', '.ixs', '.mxs',
      '.xml', '.cpg'
    ],
  },
  GeoJSON: {
    primaryExt: '.geojson',
    required: [],
  },
  KML: {
    primaryExt: '.kml',
    required: [],
  },
  GPKG: {
    primaryExt: '.gpkg',
    required: [],
  },
  'Raster (GeoTIFF)': {
    primaryExt: '.tif',
    required: [],
    optional: ['.tfw'],
  },
  NetCDF: {
    primaryExt: '.nc',
    required: [],
  },
  ZARR: {
    primaryExt: '.zarr',
    required: [],
  },
  Parquet: {
    primaryExt: '.parquet',
    required: [],
  },
  CSV: {
    primaryExt: '.csv',
    required: [],
  },
  XYZ: {
    primaryExt: '.xyz',
    required: [],
  },
};

const UploadModal: React.FC<UploadModalProps> = ({
  sessionId,
  onFilesUploaded,
  onClose,
  existingFilenames,
  onDuplicateDetected,
  setIsUploading,
}) => {
  const [selectedFormat, setSelectedFormat] = useState('');
  const [primaryExt, setPrimaryExt] = useState('');
  const [requiredFiles, setRequiredFiles] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [completeGroups, setCompleteGroups] = useState<string[]>([]);
  const [incompleteGroups, setIncompleteGroups] = useState<string[]>([]);
  const [missingExts, setMissingExts] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadDurationMs, setUploadDurationMs] = useState<number | null>(null);

  const formatMs = (ms: number) => {
    const s = ms / 1000;
    return s < 60 ? `${s.toFixed(2)} s` : `${Math.floor(s / 60)}m ${(s % 60).toFixed(0)}s`;
  };

  const handleFormatSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const format = e.target.value;
    setSelectedFormat(format);
    const config = SUPPORTED_FORMATS[format];
    if (config) {
      setPrimaryExt(config.primaryExt);
      setRequiredFiles([config.primaryExt, ...config.required]);
    }
    setFiles([]);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
    setUploadSuccess(false);
    setUploadDurationMs(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    setFiles(selected);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
    setUploadSuccess(false);
    setUploadDurationMs(null);
  };

  const handleUpload = () => {
    const existingBaseNames = new Set(
      existingFilenames.map(name =>
        name.split('/').pop()?.split('.')[0].toLowerCase()
      )
    );

    const fileGroups: Record<string, File[]> = {};
    files.forEach(file => {
      const parts = file.name.split('.');
      parts.pop();
      const base = parts.join('.');
      if (!fileGroups[base]) fileGroups[base] = [];
      fileGroups[base].push(file);
    });

    const renamedFiles: File[] = [];
    const renameMessages: string[] = [];

    Object.entries(fileGroups).forEach(([base, fileList]) => {
      let newBase = base;
      let count = 1;
      if (existingBaseNames.has(base.toLowerCase())) {
        do {
          newBase = `${base} (${count++})`;
        } while (existingBaseNames.has(newBase.toLowerCase()));

        renameMessages.push(
          ...fileList.map(file => `${file.name} ➜ ${newBase}.${file.name.split('.').pop()}`)
        );

        fileList.forEach(file => {
          const ext = file.name.split('.').pop();
          const newName = `${newBase}.${ext}`;
          renamedFiles.push(new File([file], newName, { type: file.type }));
        });

        existingBaseNames.add(newBase.toLowerCase());
      } else {
        renamedFiles.push(...fileList);
      }
    });

    if (renameMessages.length > 0) {
      const message =
        `⚠️ The following files already exist:\n` +
        `${renameMessages.join('\n')}\n\n` +
        `They will be saved with these new names. Do you want to continue?`;

      const proceed = () => uploadFiles(renamedFiles);
      onDuplicateDetected(message, proceed);
    } else {
      uploadFiles(renamedFiles);
    }
  };

  const uploadFiles = async (filesToUpload: File[]) => {
    if (!selectedFormat || filesToUpload.length === 0) {
      setIncompleteGroups(['⚠️ Please select files to upload.']);
      return;
    }

    
    const groupedExts: Record<string, string[]> = {};
    filesToUpload.forEach(file => {
      const baseName = file.name.replace(/\.[^.]+$/, '').toLowerCase();
      const ext = '.' + (file.name.split('.').pop() || '').toLowerCase();
      if (!groupedExts[baseName]) groupedExts[baseName] = [];
      groupedExts[baseName].push(ext);
    });

    const completed: string[] = [];
    const failed: string[] = [];

    Object.entries(groupedExts).forEach(([baseName, exts]) => {
      const missing = requiredFiles.filter(ext => !exts.includes(ext));
      if (missing.length === 0) completed.push(baseName);
      else failed.push(`${baseName} (missing: ${missing.join(', ')})`);
    });

    if (completed.length === 0) {
      setCompleteGroups([]);
      setIncompleteGroups(failed);
      setUploadSuccess(false);
      return;
    }

    setCompleteGroups(completed);
    setIncompleteGroups(failed);
    setUploadSuccess(false);
    setUploading(true);
    setIsUploading(true);

    const validFiles = filesToUpload.filter(file => {
      const baseName = file.name.replace(/\.[^.]+$/, '').toLowerCase();
      return completed.includes(baseName);
    });

    const formData = new FormData();
    formData.append('session_id', sessionId);
    formData.append('primary_ext', primaryExt);
    validFiles.forEach(file => formData.append('files', file));

    const start = performance.now();

    try {
      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL as string;
      const res = await axios.post(`${API_BASE_URL}/upload/`, formData);
      if (res.status === 200) {
        setUploadSuccess(true);
        onFilesUploaded();
        setFiles([]);
      } else {
        setIncompleteGroups(['❌ Upload failed: unexpected server response.']);
      }
    } catch (err) {
      console.error(err);
      setIncompleteGroups(['❌ Upload failed.']);
    } finally {
      const end = performance.now();
      setUploadDurationMs(end - start);

      setUploading(false);
      setIsUploading(false);
    }
  };

  return (
    <div className="absolute right-0 top-0 bottom-0 w-[22rem] bg-white border-l border-gray-200 shadow-lg z-40 flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center p-4 border-b">
        <h2 className="text-lg font-semibold">📁 Upload Geospatial File</h2>
        <button onClick={onClose} className="text-pink-600 text-xl hover:text-pink-800">❌</button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <label className="block text-sm font-medium mb-1">Select Primary Format</label>
        <select
          value={selectedFormat}
          onChange={handleFormatSelect}
          className="w-full mb-4 border px-3 py-2 rounded"
        >
          <option value="" disabled>Select a format</option>
          {Object.keys(SUPPORTED_FORMATS).map(format => (
            <option key={format} value={format}>{format}</option>
          ))}
        </select>

        {selectedFormat && (
          <>
            <p className="text-sm text-gray-700 mb-2">
              Required files: <strong>{requiredFiles.join(', ')}</strong>
            </p>

            <input
              type="file"
              multiple
              onChange={handleFileChange}
              accept={selectedFormat
                ? [
                    SUPPORTED_FORMATS[selectedFormat].primaryExt,
                    ...SUPPORTED_FORMATS[selectedFormat].required,
                    ...(SUPPORTED_FORMATS[selectedFormat].optional || []),
                  ].join(',')
                : undefined}
              className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4
                file:rounded-full file:border-0 file:text-sm file:font-semibold
                file:bg-black file:text-white hover:file:bg-gray-800"
            />

            {files.length > 0 && (
              <ul className="text-sm list-disc pl-5 mt-2 text-gray-800">
                {files.map((file, idx) => (
                  <li key={idx}>📄 {file.name}</li>
                ))}
              </ul>
            )}

            {missingExts.length > 0 && (
              <p className="mt-2 text-sm text-red-600">
                ⚠️ Missing: {missingExts.join(', ')}
              </p>
            )}

            <button
              onClick={handleUpload}
              disabled={uploading}
              className={`mt-4 w-full px-4 py-2 rounded text-white ${
                uploading ? 'bg-gray-400 cursor-not-allowed' : 'bg-black hover:bg-gray-800'
              }`}
            >
              {uploading ? 'Uploading…' : 'Upload'}
            </button>
          </>
        )}

        {(uploadSuccess || incompleteGroups.length > 0) && !uploading && (
          <div className="mt-3 text-sm">
            {uploadSuccess && completeGroups.length > 0 && (
              <div className="mb-2">
                <p className="font-medium text-green-700">✅ Upload complete:</p>
                <ul className="list-disc list-inside text-green-700">
                  {completeGroups.map((group, idx) => (
                    <li key={idx}>{group}</li>
                  ))}
                </ul>

                {uploadDurationMs !== null && (
                  <p className="mt-2 text-gray-600">
                    ⏱️ Upload time:{' '}
                    <span className="font-medium">{formatMs(uploadDurationMs)}</span>
                  </p>
                )}
              </div>
            )}

            {incompleteGroups.length > 0 && (
              <div>
                <p className="font-medium text-red-700">❌ Upload failed:</p>
                <ul className="list-disc list-inside text-red-700">
                  {incompleteGroups.map((group, idx) => (
                    <li key={idx}>{group}</li>
                  ))}
                </ul>

                {uploadDurationMs !== null && (
                  <p className="mt-2 text-gray-600">
                    ⏱️ Upload time:{' '}
                    <span className="font-medium">{formatMs(uploadDurationMs)}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default UploadModal;