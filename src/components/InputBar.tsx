import { useState } from 'react';
import { generateGISResponse } from '../utils/api';

const InputBar = () => {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    setFiles(prev => [...prev, ...selectedFiles]);
  };

  const handleRemoveFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && files.length === 0) return;

    try {
      setLoading(true);

      if (text.trim()) {
        const aiResponse = await generateGISResponse(text);
        setResponse(aiResponse);
      } else {
        setResponse("Files uploaded but no prompt provided.");
      }
    } catch (error: any) {
      console.error('OpenAI Error:', error);
      setResponse('❌ Failed to get response from AI.');
    } finally {
      setLoading(false);
      setText('');
      setFiles([]);
    }
  };

  return (
    <div className="w-full p-4 border-t border-gray-300 bg-white">
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-3">
        <label className="cursor-pointer text-xl">
          📎
          <input type="file" multiple className="hidden" onChange={handleFileChange} />
        </label>

        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Enter Prompt"
          className="flex-1 px-4 py-2 border border-gray-300 rounded-md"
        />

        <button
          type="submit"
          disabled={loading}
          className="bg-black text-white w-10 h-10 rounded-full text-lg flex items-center justify-center"
        >
          {loading ? '⏳' : '➤'}
        </button>
      </form>

      {files.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {files.map((file, idx) => (
            <div
              key={idx}
              className="bg-gray-200 px-3 py-1 rounded text-sm flex items-center gap-2"
            >
              📄 {file.name}
              <button
                type="button"
                onClick={() => handleRemoveFile(idx)}
                className="text-red-500"
              >
                ❌
              </button>
            </div>
          ))}
        </div>
      )}

      {response && (
        <div className="mt-4 p-4 border border-gray-200 rounded bg-gray-50 text-sm text-gray-800 whitespace-pre-wrap">
          <strong>AI Response:</strong>
          <div>{response}</div>
        </div>
      )}
    </div>
  );
};

export default InputBar;
