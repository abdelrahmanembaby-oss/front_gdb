import React, { useState } from 'react';
import type { Message, UploadedFile } from '../App';
import Popup from './Popup';

interface InputBarProps {
  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  sessionId: string;
  onFilesUploaded: () => void;
  uploadedFiles: UploadedFile[];
  onOpenUploadModal: () => void;
  onSendQuery: () => void; // New prop to trigger file panel refresh
}

const InputBar: React.FC<InputBarProps> = ({
  setMessages,
  sessionId,
  uploadedFiles,
  onOpenUploadModal,
  onSendQuery,
}) => {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [duplicatePopup, setDuplicatePopup] = useState<string | null>(null);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setText(value);

    const match = value.match(/\b(file):\s*(\S*)$/i);
    if (match) {
      const query = match[2].toLowerCase();
      const filtered = uploadedFiles
        .map(f => f.name)
        .filter(name => name.toLowerCase().includes(query));
      setSuggestions(filtered);
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
    }
  };

  const handleSuggestionClick = (filename: string) => {
    const baseName = filename.split('/').pop() || filename;
    const newText = text.replace(/\b(file):\s*\S*$/i, `file:${baseName} `);
    setText(newText);
    setShowSuggestions(false);
  };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;

    setMessages(prev => [...prev, { sender: 'user', content: text }]);
    setText('');

    try {
      setLoading(true);
      const promptForm = new FormData();
      promptForm.append('session_id', sessionId);
      promptForm.append('query', text);

      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
      const runRes = await fetch(`${API_BASE_URL}/run/`, {
        method: 'POST',
        body: promptForm,
      });

      const data = await runRes.json();

      let readableMessage = '⚠️ No assistant message found.';
      try {
        const aiMessages = data.response
          .filter((tupleList: any) => {
            const entry = Object.fromEntries(tupleList);
            return entry.type === 'ai' && entry.content;
          })
          .map((tupleList: any) => {
            const entry = Object.fromEntries(tupleList);
            return entry.content;
          });

        if (aiMessages.length > 0) {
          readableMessage = aiMessages[aiMessages.length - 1].trim();
        }
      } catch (err) {
        console.error('Failed to extract AI message:', err);
      }

      setMessages(prev => [
        ...prev,
        {
          sender: 'ai',
          content: readableMessage,
          raw: data.response,
        },
      ]);

      // Trigger FilePanel refresh
      onSendQuery();
    } catch (err) {
      console.error('Error:', err);
      setMessages(prev => [
        ...prev,
        { sender: 'ai', content: '❌ Failed to process your request.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full p-4 border-gray-300 bg-white relative">
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="text-xl cursor-pointer"
          onClick={onOpenUploadModal}
          title="Upload files"
        >
          📎
        </button>

        <input
          type="text"
          value={text}
          onChange={handleInputChange}
          placeholder="Enter Prompt"
          className="flex-1 px-4 py-2 border border-gray-300 rounded-md"
        />

        <button
          type="submit"
          disabled={loading}
          className="bg-black text-white w-10 h-10 rounded-full text-lg flex items-center justify-center z-50"
        >
          {loading ? '⏳' : '➤'}
        </button>
      </form>

      {showSuggestions && suggestions.length > 0 && (
        <ul className="absolute left-14 bottom-16 w-[calc(100%-4rem)] bg-white border border-gray-300 max-h-40 overflow-y-auto rounded shadow z-50">
          {suggestions.map((sugg, index) => (
            <li
              key={index}
              onClick={() => handleSuggestionClick(sugg)}
              className="px-4 py-2 cursor-pointer hover:bg-gray-100"
            >
              {sugg.split('/').pop()}
            </li>


          ))}
        </ul>
      )}

      {duplicatePopup && (
        <Popup message={duplicatePopup} onClose={() => setDuplicatePopup(null)} />
      )}
    </div>
  );
};

export default InputBar;
