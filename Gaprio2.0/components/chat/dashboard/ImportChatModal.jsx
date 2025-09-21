"use client";
import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

// --- Icon Imports ---
import { FiX, FiUploadCloud, FiFileText, FiLoader } from 'react-icons/fi';
import { importMessages } from '@/service/api';

// This is a standalone component designed to fit into your new dashboard.
export default function ImportChatModal({ chat, onClose, onImportSuccess }) {
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [fileName, setFileName] = useState('');
    const fileInputRef = useRef(null);

    const handleFileChange = (event) => {
        const file = event.target.files[0];
        if (file) {
            if (file.type === "text/plain") {
                setFileName(file.name);
                setError(''); // Clear previous errors
                parseAndUploadFile(file);
            } else {
                setError("Please select a valid .txt file exported from WhatsApp.");
                setFileName('');
            }
        }
    };

    const parseAndUploadFile = (file) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
            setLoading(true);
            setError('');
            const content = e.target.result;
            const lines = content.split('\n');
            const messages = [];
            
            // Regex to parse WhatsApp chat lines
            const messageRegex = /^(\d{1,2}\/\d{1,2}\/\d{2,4}), (\d{1,2}:\d{2}(?:\s?[ap]m)?) - (.*?): (.*)/i;

            let currentMessage = null;

            for (const line of lines) {
                const match = line.match(messageRegex);
                if (match) {
                    if (currentMessage) messages.push(currentMessage);
                    currentMessage = { senderName: match[3], text: match[4].trim() };
                } else if (currentMessage) {
                    // Append multi-line messages
                    currentMessage.text += '\n' + line.trim();
                }
            }
            if (currentMessage) messages.push(currentMessage);

            if (messages.length > 0) {
                try {
                    await importMessages(chat.id, messages);
                    onImportSuccess(); // Callback for successful import
                    onClose(); // Close the modal on success
                } catch (err) {
                    setError(err.message || 'Failed to import messages.');
                } finally {
                    setLoading(false);
                }
            } else {
                setError("Could not find any valid messages. The file format might be unsupported.");
                setLoading(false);
            }
        };
        reader.readAsText(file);
    };

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
            onClick={onClose}
        >
            <motion.div 
                initial={{ scale: 0.8, y: -50 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.8, y: -50 }}
                className="bg-gray-800 rounded-lg shadow-xl w-full max-w-md flex flex-col max-h-[90vh]"
                onClick={e => e.stopPropagation()}
            >
                {/* Modal Header */}
                <header className="flex items-center justify-between p-4 border-b border-gray-700 flex-shrink-0">
                    <h2 className="text-xl font-bold flex items-center gap-2"><FiUploadCloud/> Import Chat</h2>
                    <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-700 transition-colors">
                        <FiX />
                    </button>
                </header>

                {/* Modal Content */}
                <div className="p-6 text-center space-y-4">
                    <p className="text-gray-400">
                        Import your WhatsApp chat history from a `.txt` file. This will add the messages to the current conversation.
                    </p>
                    
                    {/* Hidden file input */}
                    <input type="file" accept=".txt" ref={fileInputRef} onChange={handleFileChange} className="hidden" />

                    {/* Custom file upload button */}
                    <motion.button 
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => fileInputRef.current.click()} 
                        disabled={loading}
                        className="w-full flex flex-col items-center justify-center gap-2 p-8 rounded-lg bg-gray-700/50 border-2 border-dashed border-gray-600 hover:border-indigo-500 hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? (
                            <FiLoader className="animate-spin text-3xl text-indigo-400" />
                        ) : (
                             <FiFileText className="text-3xl text-indigo-400" />
                        )}
                        <span className="font-semibold text-white">
                            {loading ? 'Processing...' : (fileName || 'Select .txt File')}
                        </span>
                        {!fileName && !loading && <span className="text-sm text-gray-400">Click here to browse</span>}
                    </motion.button>

                    <AnimatePresence>
                        {error && (
                            <motion.p 
                                initial={{ opacity: 0, y: -10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="text-red-400 text-sm"
                            >
                                {error}
                            </motion.p>
                        )}
                    </AnimatePresence>
                </div>

                {/* Modal Footer */}
                <footer className="p-4 bg-gray-800 border-t border-gray-700 flex justify-end flex-shrink-0">
                    <button onClick={onClose} className="px-6 py-2 bg-gray-600 text-white font-semibold rounded-md hover:bg-gray-500 transition-colors">
                        Cancel
                    </button>
                </footer>
            </motion.div>
        </motion.div>
    );
}
