"use client";
import { motion, AnimatePresence } from 'framer-motion';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import io from 'socket.io-client';
import { deleteMessageForEveryone } from '@/service/api';

// --- Icon Imports ---
import { FiSend, FiMoreVertical, FiTrash2, FiUsers, FiPaperclip } from 'react-icons/fi';
import { db } from '@/service/firebase';
import { useEffect, useRef, useState } from 'react';

// Assuming your server is running on this URL
const SERVER_URL = 'http://localhost:5001';

// This is a standalone component. You can drop it into your dashboard.
export default function MessagePanel({ user, chat, onOpenGroupInfo, onOpenImportModal }) {
    const [newMessage, setNewMessage] = useState('');
    const [messages, setMessages] = useState([]);
    const [socket, setSocket] = useState(null);
    const [hoveredMessageId, setHoveredMessageId] = useState(null);
    const scrollAnchorRef = useRef(null);

    // Effect to manage Socket.IO connection for real-time messages
    useEffect(() => {
        const newSocket = io(SERVER_URL);
        setSocket(newSocket);

        newSocket.on('connect', () => {
            if (chat?.id) newSocket.emit('joinRoom', chat.id);
        });

        newSocket.on('newMessage', (msg) => {
            // Add incoming messages, preventing duplicates from optimistic updates
            setMessages(prev => prev.find(m => m.id === msg.id) ? prev : [...prev, msg]);
        });
        
        // Cleanup on component unmount or when chat changes
        return () => {
            if (chat?.id) newSocket.emit('leaveRoom', chat.id);
            newSocket.disconnect();
        };
    }, [chat]);

    // Effect to fetch historical messages from Firestore
    useEffect(() => {
        if (!chat?.id) return;
        const messagesRef = collection(db, 'chats', chat.id, 'messages');
        const q = query(messagesRef, orderBy('timestamp', 'asc'));
        const unsubscribe = onSnapshot(q, (querySnapshot) => {
            const msgs = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setMessages(msgs);
        });
        return () => unsubscribe();
    }, [chat]);

    // Effect to auto-scroll to the latest message
    useEffect(() => {
        scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleSendMessage = (event) => {
        event.preventDefault();
        if (newMessage.trim() === '' || !socket) return;

        socket.emit('sendMessage', {
            roomId: chat.id,
            text: newMessage, // Correct key is 'text' for your backend
            senderId: user.uid,
            senderName: user.displayName,
        });
        setNewMessage('');
    };
    
    const handleDeleteMessage = async (messageId) => {
        if(window.confirm("Are you sure you want to delete this message for everyone?")) {
            try {
                await deleteMessageForEveryone(chat.id, messageId);
            } catch (error) {
                alert(`Error: ${error.message}`);
            }
        }
    };

    if (!chat) {
        return (
            <div className="hidden md:flex flex-col items-center justify-center h-full text-gray-500">
                <FiUsers size={60} />
                <p className="mt-4 text-lg">Select a chat to start messaging</p>
            </div>
        );
    }
    
    const displayName = chat.isGroup ? chat.name : chat.participantInfo?.[chat.members.find(uid => uid !== user.uid)] || 'Direct Message';

    return (
        <div className="flex flex-col h-full bg-gray-900">
            {/* Header */}
            <header className="flex items-center justify-between p-4 bg-gray-800 border-b border-gray-700 flex-shrink-0">
                <h2 className="text-xl font-bold text-white">{displayName}</h2>
                <div className="flex items-center gap-2">
                    <button onClick={onOpenImportModal} className="p-2 rounded-full hover:bg-gray-700 transition-colors" title="Import Chat">
                        <FiPaperclip />
                    </button>
                    {chat.isGroup && (
                        <button onClick={onOpenGroupInfo} className="p-2 rounded-full hover:bg-gray-700 transition-colors" title="Group Settings">
                            <FiUsers />
                        </button>
                    )}
                </div>
            </header>

            {/* Message Area */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {messages.map(msg => {
                    const isSender = msg.senderId === user.uid;
                    return (
                        <motion.div 
                            key={msg.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            onHoverStart={() => setHoveredMessageId(msg.id)}
                            onHoverEnd={() => setHoveredMessageId(null)}
                            className={`group flex items-end gap-2 ${isSender ? 'justify-end' : 'justify-start'}`}
                        >
                            {/* Delete Button - only for sender and shows on hover */}
                            {isSender && (
                                <AnimatePresence>
                                {hoveredMessageId === msg.id && (
                                    <motion.button 
                                        initial={{ opacity: 0, scale: 0.5 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        exit={{ opacity: 0, scale: 0.5 }}
                                        onClick={() => handleDeleteMessage(msg.id)}
                                        className="p-2 rounded-full text-gray-500 hover:bg-red-500/20 hover:text-red-400"
                                    >
                                        <FiTrash2 size={16} />
                                    </motion.button>
                                )}
                                </AnimatePresence>
                            )}
                            
                            {/* Message Bubble */}
                            <div className={`max-w-xs md:max-w-md p-3 rounded-2xl ${isSender ? 'bg-indigo-600 rounded-br-none' : 'bg-gray-700 rounded-bl-none'}`}>
                                {chat.isGroup && !isSender && (
                                    <p className="text-xs font-bold text-indigo-300 mb-1">{msg.senderName}</p>
                                )}
                                <p className="whitespace-pre-wrap break-words text-white">{msg.text}</p>
                            </div>
                        </motion.div>
                    );
                })}
                <div ref={scrollAnchorRef} />
            </div>

            {/* Message Input Form */}
            <form onSubmit={handleSendMessage} className="p-4 bg-gray-800 border-t border-gray-700 flex-shrink-0">
                <div className="flex items-center bg-gray-700 rounded-full px-4 py-2">
                    <input
                        type="text"
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        placeholder="Type a message..."
                        className="flex-1 bg-transparent text-white placeholder-gray-400 outline-none"
                    />
                    <button 
                        type="submit" 
                        className="p-2 rounded-full bg-indigo-600 hover:bg-indigo-500 transition-colors disabled:bg-gray-600 disabled:cursor-not-allowed" 
                        disabled={!newMessage.trim()}
                    >
                        <FiSend className="text-white" />
                    </button>
                </div>
            </form>
        </div>
    );
}
